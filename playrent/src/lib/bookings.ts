// Бронювання: створення, зміна статусів, пошук, статистика.
// Бронювання може містити кілька учасників (родина, друзі). Захист від подвійного бронювання:
// кожна фізична одиниця резервується у транзакції BEGIN IMMEDIATE, а перетин періодів
// перевіряється SQL-умовою BUSY_EXISTS (позиції групи вставляються послідовно, тож вже
// закріплені за цією ж групою одиниці рахуються зайнятими).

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
  personId: number | null;
  itemId: number | null;
  unitCode: string | null;
  category: Category;
  name: string;
  sizeText: string;
  pricePerDay: number;
}

export interface PersonView {
  id: number;
  role: string;
  firstName: string;
  lastName: string;
  heightCm: number;
  weightKg: number;
  footEu: number;
  level: 1 | 2 | 3;
  items: BookingItemView[];
}

export interface BookingView {
  id: number;
  code: string;
  status: BookingStatus;
  /** Контактна особа = перший учасник. */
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
  people: PersonView[];
  /** Усі позиції всіх учасників (плоский список). */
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
  const ph = ids.map(() => '?').join(',');
  const items = db
    .prepare(
      `SELECT bi.id, bi.booking_id, bi.person_id, bi.item_id, bi.category, bi.name, bi.size_text, bi.price_per_day, u.code AS unit_code
       FROM booking_items bi LEFT JOIN units u ON u.id = bi.unit_id
       WHERE bi.booking_id IN (${ph}) ORDER BY bi.id`,
    )
    .all(...ids) as unknown as Array<{
    id: number; booking_id: number; person_id: number | null; item_id: number | null; category: Category;
    name: string; size_text: string; price_per_day: number; unit_code: string | null;
  }>;
  const people = db
    .prepare(`SELECT * FROM booking_people WHERE booking_id IN (${ph}) ORDER BY position, id`)
    .all(...ids) as unknown as Array<{
    id: number; booking_id: number; role: string; first_name: string; last_name: string;
    height_cm: number; weight_kg: number; foot_eu: number; level: 1 | 2 | 3;
  }>;
  const itemsBy = new Map<number, BookingItemView[]>();
  const personItems = new Map<number, BookingItemView[]>();
  for (const i of items) {
    const v: BookingItemView = {
      id: i.id, personId: i.person_id, itemId: i.item_id, unitCode: i.unit_code, category: i.category,
      name: i.name, sizeText: i.size_text, pricePerDay: i.price_per_day,
    };
    (itemsBy.get(i.booking_id) ?? itemsBy.set(i.booking_id, []).get(i.booking_id)!).push(v);
    if (i.person_id != null) (personItems.get(i.person_id) ?? personItems.set(i.person_id, []).get(i.person_id)!).push(v);
  }
  const peopleBy = new Map<number, PersonView[]>();
  for (const p of people) {
    const v: PersonView = {
      id: p.id, role: p.role, firstName: p.first_name, lastName: p.last_name, heightCm: p.height_cm,
      weightKg: p.weight_kg, footEu: p.foot_eu, level: p.level, items: personItems.get(p.id) ?? [],
    };
    (peopleBy.get(p.booking_id) ?? peopleBy.set(p.booking_id, []).get(p.booking_id)!).push(v);
  }
  return rows.map((r) => ({
    id: r.id, code: r.code, status: r.status, firstName: r.first_name, lastName: r.last_name, phone: r.phone,
    heightCm: r.height_cm, weightKg: r.weight_kg, footEu: r.foot_eu, level: r.level,
    startDate: r.start_date, endDate: r.end_date, days: r.days, pickupTime: r.pickup_time, total: r.total,
    staffNote: r.staff_note, isDemo: !!r.is_demo, createdAt: r.created_at,
    people: peopleBy.get(r.id) ?? [], items: itemsBy.get(r.id) ?? [],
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
  const { phone, people, rental: r } = input;
  const today = todayISO();
  if (!opts.seed) {
    if (r.startDate < today) throw new AppError(400, 'bad_date', 'Дата видачі не може бути в минулому');
    if (r.startDate > addDays(today, MAX_ADVANCE_DAYS))
      throw new AppError(400, 'bad_date', `Бронювання доступне не раніше ніж за ${MAX_ADVANCE_DAYS} днів`);
  }
  const endDate = addDays(r.startDate, r.days - 1);

  const id = tx(db, () => {
    // 1. Валідація позицій кожного учасника: по одній на категорію
    const resolved = people.map((p, idx) => {
      const items = [...new Set(p.itemIds)].map((iid) => {
        const it = getItem(db, iid);
        if (!it) throw new AppError(400, 'item_not_found', 'Одну з позицій не знайдено — оновіть підбір');
        return it;
      });
      if (new Set(items.map((i) => i.category)).size !== items.length)
        throw new AppError(400, 'dup_category', `Учасник ${idx + 1}: можна обрати лише одну позицію кожної категорії`);
      return items;
    });

    // 2. Слот видачі
    if (!opts.seed) {
      const load = slotLoad(db, r.startDate)[r.pickupTime] ?? 0;
      if (load >= SLOT_CAPACITY)
        throw new AppError(409, 'slot_full', `Час ${r.pickupTime} вже заповнений. Оберіть інший слот`, { slot: r.pickupTime });
    }

    // 3. Попередня перевірка наявності для всієї групи (щоб повідомити про всі проблеми одразу):
    //    кількість запитів на позицію не має перевищувати кількість вільних одиниць.
    const need = new Map<number, { n: number; name: string }>();
    for (const items of resolved) for (const it of items) {
      const e = need.get(it.id) ?? { n: 0, name: `${it.brand} ${it.name} ${sizeText(it.category, it.sizeValue, it.sizeLabel)}`.trim() };
      e.n++;
      need.set(it.id, e);
    }
    const unavailable: { itemId: number; name: string; need: number; free: number }[] = [];
    for (const [itemId, e] of need) {
      const free = freeUnits(db, itemId, r.startDate, endDate).length;
      if (free < e.n) unavailable.push({ itemId, name: e.name, need: e.n, free });
    }
    if (unavailable.length)
      throw new AppError(
        409,
        'unavailable',
        `Недостатньо спорядження на ці дати: ${unavailable.map((u) => `${u.name} (потрібно ${u.need}, вільно ${u.free})`).join('; ')}. Оберіть іншу позицію`,
        { unavailable },
      );

    // 4. Ціна — рахується на сервері з цін у БД
    const price = calcPrice(resolved.flat().map((i) => i.pricePerDay), r.days);

    let code = genCode();
    for (let i = 0; i < 5 && db.prepare('SELECT 1 FROM bookings WHERE code = ?').get(code); i++) code = genCode();
    const c = people[0];
    const status = opts.seed?.status ?? 'pending';
    const res = db
      .prepare(
        `INSERT INTO bookings (code,status,first_name,last_name,phone,height_cm,weight_kg,foot_eu,level,
           start_date,end_date,days,pickup_time,total,is_demo)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        code, status, c.firstName, c.lastName, phone, c.heightCm, c.weightKg, c.footEu, c.level,
        r.startDate, endDate, r.days, r.pickupTime, price.total, opts.seed?.demo ? 1 : 0,
      );
    const bid = Number(res.lastInsertRowid);
    const insPerson = db.prepare(
      `INSERT INTO booking_people (booking_id,position,role,first_name,last_name,height_cm,weight_kg,foot_eu,level) VALUES (?,?,?,?,?,?,?,?,?)`,
    );
    const insItem = db.prepare(
      `INSERT INTO booking_items (booking_id,person_id,item_id,unit_id,category,name,size_text,price_per_day) VALUES (?,?,?,?,?,?,?,?)`,
    );
    // Позиції вставляються послідовно: кожна наступна бачить вже закріплені за групою одиниці як зайняті.
    people.forEach((p, idx) => {
      const pid = Number(insPerson.run(bid, idx, p.role ?? '', p.firstName, p.lastName, p.heightCm, p.weightKg, p.footEu, p.level).lastInsertRowid);
      for (const it of resolved[idx]) {
        const free = freeUnits(db, it.id, r.startDate, endDate);
        if (!free.length) throw new AppError(409, 'unavailable', `Щойно закінчилась наявність: ${it.name}`, { unavailable: [{ itemId: it.id, name: it.name }] });
        insItem.run(bid, pid, it.id, free[0].id, it.category, `${it.brand} ${it.name}`.trim(), sizeText(it.category, it.sizeValue, it.sizeLabel), it.pricePerDay);
      }
    });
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
    const names = new Map<number, string>();
    for (const p of db.prepare('SELECT booking_id, first_name, last_name FROM booking_people').all() as unknown as { booking_id: number; first_name: string; last_name: string }[])
      names.set(p.booking_id, (names.get(p.booking_id) ?? '') + ` ${p.first_name} ${p.last_name}`.toLocaleLowerCase('uk'));
    list = rows.filter(
      (r) =>
        (names.get(r.id) ?? '').includes(ql) ||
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
  const issued = one<{ n: number }>(`SELECT COUNT(*) n FROM booking_people WHERE booking_id IN (SELECT id FROM bookings WHERE status = 'issued')`).n;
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
