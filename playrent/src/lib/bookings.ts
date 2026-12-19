// Бронювання: створення, зміна статусів, пошук, статистика.
// Захист від подвійного бронювання: кожна фізична одиниця резервується у транзакції
// BEGIN IMMEDIATE, а перетин періодів перевіряється SQL-умовою BUSY_EXISTS.

import { randomInt } from 'node:crypto';
import type { DB } from './db.ts';
import { tx } from './db.ts';
import { AppError } from './errors.ts';
import { BUSY_EXISTS, freeUnits, slotLoad } from './availability.ts';
import { getItem } from './inventory.ts';
import { calcPrice } from './pricing.ts';
import { addDays, SLOT_CAPACITY, MAX_ADVANCE_DAYS, todayISO } from './dates.ts';
import {
  type BookingStatus,
  type Category,
  HOLDING_STATUSES,
  STATUS_LABEL,
  STATUSES,
  isHolding,
  sizeText,
} from './types.ts';
import type { BookingInput } from './validation.ts';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function genCode(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `PR-${s}`;
}

export interface BookingItemView {
  id: number;
  itemId: number | null;
  unitCode: string | null;
  category: Category;
  name: string;
  sizeText: string;
  pricePerDay: number;
}

export interface BookingView {
  id: number;
  code: string;
  status: BookingStatus;
  firstName: string;
  lastName: string;
  phone: string;
  heightCm: number;
  weightKg: number;
  footEu: number;
  level: 1 | 2 | 3;
  startDate: string;
  endDate: string;
  days: number;
  pickupTime: string;
  total: number;
  staffNote: string;
  isDemo: boolean;
  createdAt: string;
  items: BookingItemView[];
}

interface BookingRow {
  id: number;
  code: string;
  status: BookingStatus;
  first_name: string;
  last_name: string;
  phone: string;
  height_cm: number;
  weight_kg: number;
  foot_eu: number;
  level: 1 | 2 | 3;
  start_date: string;
  end_date: string;
  days: number;
  pickup_time: string;
  total: number;
  staff_note: string;
  is_demo: number;
  created_at: string;
}

function hydrate(db: DB, rows: BookingRow[]): BookingView[] {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const items = db
    .prepare(
      `SELECT bi.id, bi.booking_id, bi.item_id, bi.category, bi.name, bi.size_text, bi.price_per_day, u.code AS unit_code
       FROM booking_items bi LEFT JOIN units u ON u.id = bi.unit_id
       WHERE bi.booking_id IN (${ids.map(() => '?').join(',')}) ORDER BY bi.id`,
    )
    .all(...ids) as unknown as Array<{
    id: number;
    booking_id: number;
    item_id: number | null;
    category: Category;
    name: string;
    size_text: string;
    price_per_day: number;
    unit_code: string | null;
  }>;
  const by = new Map<number, BookingItemView[]>();
  for (const i of items) {
    const arr = by.get(i.booking_id) ?? [];
    arr.push({
      id: i.id,
      itemId: i.item_id,
      unitCode: i.unit_code,
      category: i.category,
      name: i.name,
      sizeText: i.size_text,
      pricePerDay: i.price_per_day,
    });
    by.set(i.booking_id, arr);
  }
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    status: r.status,
    firstName: r.first_name,
    lastName: r.last_name,
    phone: r.phone,
    heightCm: r.height_cm,
    weightKg: r.weight_kg,
    footEu: r.foot_eu,
    level: r.level,
    startDate: r.start_date,
    endDate: r.end_date,
    days: r.days,
    pickupTime: r.pickup_time,
    total: r.total,
    staffNote: r.staff_note,
    isDemo: !!r.is_demo,
    createdAt: r.created_at,
    items: by.get(r.id) ?? [],
  }));
}

export function getBookingByCode(db: DB, code: string): BookingView | null {
  const r = db.prepare('SELECT * FROM bookings WHERE code = ?').get(code.toUpperCase()) as unknown as BookingRow | undefined;
  return r ? hydrate(db, [r])[0] : null;
}

export function getBookingById(db: DB, id: number): BookingView | null {
  const r = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as unknown as BookingRow | undefined;
  return r ? hydrate(db, [r])[0] : null;
}

export interface CreateOpts {
  /** Для сид-даних: дозволяє дати в минулому та статуси, відмінні від pending. */
  seed?: { status: BookingStatus; demo: boolean };
}

export function createBooking(db: DB, input: BookingInput, opts: CreateOpts = {}): BookingView {
  const { customer: c, rental: r, itemIds } = input;
  const today = todayISO();
  if (!opts.seed) {
    if (r.startDate < today) throw new AppError(400, 'bad_date', 'Дата видачі не може бути в минулому');
    if (r.startDate > addDays(today, MAX_ADVANCE_DAYS))
      throw new AppError(400, 'bad_date', `Бронювання доступне не раніше ніж за ${MAX_ADVANCE_DAYS} днів`);
  }
  const endDate = addDays(r.startDate, r.days - 1);

  const id = tx(db, () => {
    // 1. Позиції: по одній на категорію
    const items = [...new Set(itemIds)].map((iid) => {
      const it = getItem(db, iid);
      if (!it) throw new AppError(400, 'item_not_found', 'Одну з позицій не знайдено — оновіть підбір');
      return it;
    });
    const cats = new Set(items.map((i) => i.category));
    if (cats.size !== items.length) throw new AppError(400, 'dup_category', 'Можна обрати лише одну позицію кожної категорії');

    // 2. Слот видачі
    if (!opts.seed) {
      const load = slotLoad(db, r.startDate)[r.pickupTime] ?? 0;
      if (load >= SLOT_CAPACITY)
        throw new AppError(409, 'slot_full', `Час ${r.pickupTime} вже заповнений. Оберіть інший слот`, { slot: r.pickupTime });
    }

    // 3. Резервування конкретних одиниць (перевірка перетину періодів)
    const picked: { item: (typeof items)[number]; unitId: number }[] = [];
    const unavailable: { itemId: number; name: string }[] = [];
    for (const it of items) {
      const free = freeUnits(db, it.id, r.startDate, endDate);
      if (!free.length) unavailable.push({ itemId: it.id, name: it.name });
      else picked.push({ item: it, unitId: free[0].id });
    }
    if (unavailable.length)
      throw new AppError(
        409,
        'unavailable',
        `Щойно закінчилась наявність: ${unavailable.map((u) => u.name).join(', ')}. Оберіть іншу позицію`,
        { unavailable },
      );

    // 4. Ціна — рахується на сервері з цін у БД
    const price = calcPrice(
      picked.map((p) => p.item.pricePerDay),
      r.days,
    );

    let code = genCode();
    for (let i = 0; i < 5 && db.prepare('SELECT 1 FROM bookings WHERE code = ?').get(code); i++) code = genCode();

    const status = opts.seed?.status ?? 'pending';
    const res = db
      .prepare(
        `INSERT INTO bookings (code,status,first_name,last_name,phone,height_cm,weight_kg,foot_eu,level,
           start_date,end_date,days,pickup_time,total,is_demo)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        code, status, c.firstName, c.lastName, c.phone, c.heightCm, c.weightKg, c.footEu, c.level,
        r.startDate, endDate, r.days, r.pickupTime, price.total, opts.seed?.demo ? 1 : 0,
      );
    const bid = Number(res.lastInsertRowid);
    const ins = db.prepare(
      `INSERT INTO booking_items (booking_id,item_id,unit_id,category,name,size_text,price_per_day) VALUES (?,?,?,?,?,?,?)`,
    );
    for (const p of picked)
      ins.run(bid, p.item.id, p.unitId, p.item.category, `${p.item.brand} ${p.item.name}`.trim(), sizeText(p.item.category, p.item.sizeValue, p.item.sizeLabel), p.item.pricePerDay);
    return bid;
  });
  return getBookingById(db, id)!;
}

/** Зміна статусу. Повернення до «активного» статусу перевіряє, що одиниці досі вільні. */
export function setStatus(db: DB, id: number, status: BookingStatus, staffNote?: string): BookingView {
  if (!STATUSES.includes(status)) throw new AppError(400, 'bad_status', 'Невідомий статус');
  tx(db, () => {
    const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as unknown as BookingRow | undefined;
    if (!b) throw new AppError(404, 'not_found', 'Бронювання не знайдено');
    if (!isHolding(b.status) && isHolding(status)) {
      // Бронювання «оживає» — перевіряємо одиниці, при потребі підбираємо заміну того ж типу.
      const rows = db
        .prepare('SELECT bi.id, bi.item_id, bi.unit_id, bi.name FROM booking_items bi WHERE bi.booking_id = ?')
        .all(id) as unknown as { id: number; item_id: number | null; unit_id: number | null; name: string }[];
      for (const row of rows) {
        const ok =
          row.unit_id != null &&
          !!db
            .prepare(
              `SELECT 1 FROM units u WHERE u.id = @unit AND u.status = 'active' AND NOT ${BUSY_EXISTS}`,
            )
            .get({ unit: row.unit_id, start: b.start_date, end: b.end_date, exclude: id });
        if (ok) continue;
        const free = row.item_id != null ? freeUnits(db, row.item_id, b.start_date, b.end_date, id) : [];
        if (!free.length)
          throw new AppError(409, 'unavailable', `Не можна відновити: «${row.name}» вже зайнято іншим бронюванням`);
        db.prepare('UPDATE booking_items SET unit_id = ? WHERE id = ?').run(free[0].id, row.id);
      }
    }
    db.prepare(
      `UPDATE bookings SET status = ?, staff_note = COALESCE(?, staff_note), updated_at = datetime('now') WHERE id = ?`,
    ).run(status, staffNote ?? null, id);
  });
  return getBookingById(db, id)!;
}

export function listBookings(db: DB, opts: { q?: string; status?: BookingStatus | 'all'; date?: string } = {}): BookingView[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (opts.status && opts.status !== 'all') {
    where.push('status = ?');
    params.push(opts.status);
  }
  if (opts.date) {
    where.push('start_date <= ? AND end_date >= ?');
    params.push(opts.date, opts.date);
  }
  const rows = db
    .prepare(`SELECT * FROM bookings ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY start_date DESC, pickup_time, id DESC`)
    .all(...params) as unknown as BookingRow[];
  let list = rows;
  const q = opts.q?.trim();
  if (q) {
    // Фільтр у JS: SQLite LIKE не регістронезалежний для кирилиці.
    const ql = q.toLocaleLowerCase('uk');
    const qd = q.replace(/\D/g, '');
    list = rows.filter(
      (r) =>
        r.last_name.toLocaleLowerCase('uk').includes(ql) ||
        r.first_name.toLocaleLowerCase('uk').includes(ql) ||
        r.code.toLowerCase().includes(ql) ||
        (qd.length >= 3 && r.phone.replace(/\D/g, '').includes(qd)),
    );
  }
  return hydrate(db, list);
}

export interface Stats {
  today: string;
  todayBookings: number;
  waiting: number;
  issued: number;
  freeUnits: number;
  totalUnits: number;
  revenueToday: number;
  revenueTotal: number;
  byStatus: Record<BookingStatus, number>;
}

export function getStats(db: DB): Stats {
  const today = todayISO();
  const one = <T>(sql: string, ...p: (string | number)[]) => db.prepare(sql).get(...p) as unknown as T;
  const hold = HOLDING_STATUSES.map((s) => `'${s}'`).join(',');
  const todayBookings = one<{ n: number }>(`SELECT COUNT(*) n FROM bookings WHERE start_date = ? AND status <> 'cancelled'`, today).n;
  const waiting = one<{ n: number }>(`SELECT COUNT(*) n FROM bookings WHERE start_date = ? AND status IN ('pending','confirmed','ready')`, today).n;
  const issued = one<{ n: number }>(`SELECT COUNT(*) n FROM bookings WHERE status = 'issued'`).n;
  const units = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN u.status='active' AND NOT ${BUSY_EXISTS} THEN 1 ELSE 0 END),0) AS free
       FROM units u`,
    )
    .get({ start: today, end: today, exclude: null }) as unknown as { total: number; free: number };
  const revenueToday = one<{ s: number | null }>(`SELECT SUM(total) s FROM bookings WHERE start_date = ? AND status <> 'cancelled'`, today).s ?? 0;
  const revenueTotal = one<{ s: number | null }>(`SELECT SUM(total) s FROM bookings WHERE status NOT IN ('cancelled')`).s ?? 0;
  const rows = db.prepare('SELECT status, COUNT(*) n FROM bookings GROUP BY status').all() as unknown as { status: BookingStatus; n: number }[];
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<BookingStatus, number>;
  for (const r of rows) byStatus[r.status] = r.n;
  void hold;
  return {
    today,
    todayBookings,
    waiting,
    issued,
    freeUnits: units.free,
    totalUnits: units.total,
    revenueToday,
    revenueTotal,
    byStatus,
  };
}

export { STATUS_LABEL };
