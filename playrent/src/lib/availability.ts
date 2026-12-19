// Наявність обладнання на заданий період — рахується з реальних одиниць і бронювань у БД.

import type { DB } from './db.ts';
import { HOLDING_STATUSES } from './types.ts';

const HOLD_SQL = HOLDING_STATUSES.map((s) => `'${s}'`).join(',');

/** SQL-умова: одиниця u зайнята активним бронюванням, що перетинається з [start, end]. */
export const BUSY_EXISTS = `EXISTS (
  SELECT 1 FROM booking_items bi JOIN bookings b ON b.id = bi.booking_id
  WHERE bi.unit_id = u.id AND b.status IN (${HOLD_SQL})
    AND b.start_date <= @end AND b.end_date >= @start
    AND (@exclude IS NULL OR b.id <> @exclude)
)`;

export interface ItemAvailability {
  itemId: number;
  total: number; // усі одиниці
  free: number; // вільні на період
  busy: number; // зайняті на період
  maintenance: number;
}

export function getAvailability(db: DB, start: string, end: string, excludeBookingId: number | null = null) {
  const rows = db
    .prepare(
      `SELECT i.id AS itemId,
              COUNT(u.id) AS total,
              COALESCE(SUM(CASE WHEN u.status = 'maintenance' THEN 1 ELSE 0 END), 0) AS maintenance,
              COALESCE(SUM(CASE WHEN u.status = 'active' AND ${BUSY_EXISTS} THEN 1 ELSE 0 END), 0) AS busy,
              COALESCE(SUM(CASE WHEN u.status = 'active' AND NOT ${BUSY_EXISTS} THEN 1 ELSE 0 END), 0) AS free
       FROM items i LEFT JOIN units u ON u.item_id = i.id
       GROUP BY i.id`,
    )
    .all({ start, end, exclude: excludeBookingId }) as unknown as ItemAvailability[];
  const map = new Map<number, ItemAvailability>();
  for (const r of rows) map.set(r.itemId, r);
  return map;
}

/** Вільні одиниці конкретної позиції (за зростанням id). */
export function freeUnits(db: DB, itemId: number, start: string, end: string, excludeBookingId: number | null = null) {
  return db
    .prepare(
      `SELECT u.id, u.code FROM units u
       WHERE u.item_id = @item AND u.status = 'active' AND NOT ${BUSY_EXISTS}
       ORDER BY u.id`,
    )
    .all({ item: itemId, start, end, exclude: excludeBookingId }) as unknown as { id: number; code: string }[];
}

/** Скільки бронювань вже стоїть на кожен слот видачі у заданий день. */
export function slotLoad(db: DB, date: string): Record<string, number> {
  const rows = db
    .prepare(
      `SELECT pickup_time AS t, COUNT(*) AS n FROM bookings
       WHERE start_date = ? AND status IN (${HOLD_SQL}) GROUP BY pickup_time`,
    )
    .all(date) as unknown as { t: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.t, r.n]));
}
