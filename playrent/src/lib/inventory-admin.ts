// Керування складом для адмін-панелі.

import type { DB } from './db.ts';
import { tx } from './db.ts';
import { AppError } from './errors.ts';
import { addUnits, getItem, listItems } from './inventory.ts';
import { getAvailability } from './availability.ts';
import { HOLDING_STATUSES, type Category, type Item } from './types.ts';
import type { ItemInput } from './validation.ts';
import { todayISO } from './dates.ts';

const HOLD = HOLDING_STATUSES.map((s) => `'${s}'`).join(',');

export interface UnitView {
  id: number;
  code: string;
  status: 'active' | 'maintenance';
  /** Код бронювання, що тримає одиницю сьогодні (якщо є). */
  busyBooking: string | null;
  /** Є майбутні/поточні утримання — видалити не можна. */
  held: boolean;
}

export interface InventoryRow {
  item: Item;
  total: number;
  free: number;
  busy: number;
  maintenance: number;
  units: UnitView[];
}

export function listInventory(db: DB): InventoryRow[] {
  const today = todayISO();
  const avail = getAvailability(db, today, today);
  const units = db
    .prepare(
      `SELECT u.id, u.item_id AS itemId, u.code, u.status,
        (SELECT b.code FROM booking_items bi JOIN bookings b ON b.id = bi.booking_id
          WHERE bi.unit_id = u.id AND b.status IN (${HOLD}) AND b.start_date <= @t AND b.end_date >= @t LIMIT 1) AS busyBooking,
        EXISTS (SELECT 1 FROM booking_items bi JOIN bookings b ON b.id = bi.booking_id
          WHERE bi.unit_id = u.id AND b.status IN (${HOLD}) AND b.end_date >= @t) AS held
       FROM units u ORDER BY u.id`,
    )
    .all({ t: today }) as unknown as (Omit<UnitView, "held"> & { itemId: number; held: number })[];
  const byItem = new Map<number, UnitView[]>();
  for (const u of units) {
    const arr = byItem.get(u.itemId) ?? [];
    arr.push({ id: u.id, code: u.code, status: u.status, busyBooking: u.busyBooking, held: !!u.held });
    byItem.set(u.itemId, arr);
  }
  return listItems(db).map((item) => {
    const a = avail.get(item.id);
    return {
      item,
      total: a?.total ?? 0,
      free: a?.free ?? 0,
      busy: a?.busy ?? 0,
      maintenance: a?.maintenance ?? 0,
      units: byItem.get(item.id) ?? [],
    };
  });
}

export function createItem(db: DB, input: ItemInput): Item {
  const id = tx(db, () => {
    const r = db
      .prepare(
        `INSERT INTO items (category,name,brand,description,level_min,level_max,size_value,size_label,weight_min,weight_max,flex,price_per_day,is_demo)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)`,
      )
      .run(
        input.category, input.name, input.brand, input.description, input.levelMin, input.levelMax,
        input.sizeValue ?? null, input.sizeLabel || null, input.weightMin ?? null, input.weightMax ?? null,
        input.flex ?? null, input.pricePerDay,
      );
    const id = Number(r.lastInsertRowid);
    addUnits(db, id, input.category as Category, input.quantity);
    return id;
  });
  return getItem(db, id)!;
}

export function updateItem(db: DB, id: number, input: ItemInput): Item {
  tx(db, () => {
    const cur = getItem(db, id);
    if (!cur) throw new AppError(404, 'not_found', 'Позицію не знайдено');
    if (cur.category !== input.category)
      throw new AppError(400, 'category_locked', 'Категорію існуючої позиції змінити не можна');
    db.prepare(
      `UPDATE items SET name=?,brand=?,description=?,level_min=?,level_max=?,size_value=?,size_label=?,
         weight_min=?,weight_max=?,flex=?,price_per_day=? WHERE id=?`,
    ).run(
      input.name, input.brand, input.description, input.levelMin, input.levelMax, input.sizeValue ?? null,
      input.sizeLabel || null, input.weightMin ?? null, input.weightMax ?? null, input.flex ?? null,
      input.pricePerDay, id,
    );
    const n = (db.prepare('SELECT COUNT(*) n FROM units WHERE item_id = ?').get(id) as unknown as { n: number }).n;
    if (input.quantity > n) addUnits(db, id, cur.category, input.quantity - n);
    else if (input.quantity < n) {
      const removable = db
        .prepare(
          `SELECT u.id FROM units u WHERE u.item_id = ?
             AND NOT EXISTS (SELECT 1 FROM booking_items bi JOIN bookings b ON b.id = bi.booking_id
                             WHERE bi.unit_id = u.id AND b.status IN (${HOLD}))
           ORDER BY (u.status = 'maintenance') DESC, u.id DESC`,
        )
        .all(id) as unknown as { id: number }[];
      const need = n - input.quantity;
      if (removable.length < need)
        throw new AppError(
          409,
          'units_held',
          `Не можна зменшити до ${input.quantity}: частина одиниць закріплена за активними бронюваннями (вільних для видалення — ${removable.length})`,
        );
      const del = db.prepare('DELETE FROM units WHERE id = ?');
      for (const r of removable.slice(0, need)) del.run(r.id);
    }
  });
  return getItem(db, id)!;
}

export function deleteItem(db: DB, id: number) {
  tx(db, () => {
    if (!getItem(db, id)) throw new AppError(404, 'not_found', 'Позицію не знайдено');
    const held = db
      .prepare(
        `SELECT COUNT(*) n FROM booking_items bi JOIN bookings b ON b.id = bi.booking_id
         WHERE bi.item_id = ? AND b.status IN (${HOLD})`,
      )
      .get(id) as unknown as { n: number };
    if (held.n > 0)
      throw new AppError(409, 'item_held', `Позиція використовується у ${held.n} активних бронюваннях — спершу скасуйте або завершіть їх`);
    db.prepare('DELETE FROM items WHERE id = ?').run(id);
  });
}

export function setUnitStatus(db: DB, unitId: number, status: 'active' | 'maintenance') {
  const r = db.prepare('UPDATE units SET status = ? WHERE id = ?').run(status, unitId);
  if (!r.changes) throw new AppError(404, 'not_found', 'Одиницю не знайдено');
}
