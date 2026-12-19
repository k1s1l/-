// Шар доступу до БД. SQLite (вбудований у Node 22+ модуль node:sqlite) — нуль нативних залежностей,
// файл БД лежить у ./data. Усі сервіси приймають `db` першим аргументом, тому легко замінити на
// Supabase/Postgres — див. README, розділ «Міграція на Supabase».

import type { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { seedDemo } from './seed.ts';

export type DB = DatabaseSync;

const SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  level_min INTEGER NOT NULL DEFAULT 1,
  level_max INTEGER NOT NULL DEFAULT 3,
  size_value REAL,
  size_label TEXT,
  weight_min REAL,
  weight_max REAL,
  flex INTEGER,
  price_per_day INTEGER NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Кожна фізична одиниця обладнання — окремий рядок (щоб уникнути подвійного бронювання).
CREATE TABLE IF NOT EXISTS units (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','maintenance'))
);
CREATE INDEX IF NOT EXISTS idx_units_item ON units(item_id);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  height_cm INTEGER NOT NULL,
  weight_kg INTEGER NOT NULL,
  foot_eu REAL NOT NULL,
  level INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  days INTEGER NOT NULL,
  pickup_time TEXT NOT NULL,
  total INTEGER NOT NULL,
  staff_note TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bookings_dates ON bookings(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_bookings_phone ON bookings(phone);

-- Учасники бронювання (група: родина, друзі…). Контакт/перша людина дублюється в bookings.*
CREATE TABLE IF NOT EXISTS booking_people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  height_cm INTEGER NOT NULL,
  weight_kg INTEGER NOT NULL,
  foot_eu REAL NOT NULL,
  level INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_people_booking ON booking_people(booking_id);

CREATE TABLE IF NOT EXISTS booking_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  person_id INTEGER REFERENCES booking_people(id) ON DELETE CASCADE,
  item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
  unit_id INTEGER REFERENCES units(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  size_text TEXT NOT NULL DEFAULT '',
  price_per_day INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bi_unit ON booking_items(unit_id);
CREATE INDEX IF NOT EXISTS idx_bi_booking ON booking_items(booking_id);

CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT ''
);
`;

const g = globalThis as unknown as { __playrentDb?: DB };

export function getDb(): DB {
  if (g.__playrentDb) return g.__playrentDb;
  const sqlite = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'playrent.db');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new sqlite.DatabaseSync(file);
  db.exec(SCHEMA);
  migrate(db);
  g.__playrentDb = db;
  const n = db.prepare('SELECT COUNT(*) AS n FROM items').get() as { n: number };
  if (n.n === 0) seedDemo(db);
  return db;
}

/** Міграція зі старої схеми (до груп): додає person_id і створює по одній людині для кожної броні. */
function migrate(db: DB) {
  const cols = db.prepare('PRAGMA table_info(booking_items)').all() as unknown as { name: string }[];
  if (!cols.some((c) => c.name === 'person_id')) db.exec('ALTER TABLE booking_items ADD COLUMN person_id INTEGER');
  const orphans = db.prepare('SELECT id FROM bookings WHERE id NOT IN (SELECT booking_id FROM booking_people)').all() as unknown as { id: number }[];
  for (const o of orphans) {
    const r = db
      .prepare(
        `INSERT INTO booking_people (booking_id, position, first_name, last_name, height_cm, weight_kg, foot_eu, level)
         SELECT id, 0, first_name, last_name, height_cm, weight_kg, foot_eu, level FROM bookings WHERE id = ?`,
      )
      .run(o.id);
    db.prepare('UPDATE booking_items SET person_id = ? WHERE booking_id = ?').run(Number(r.lastInsertRowid), o.id);
  }
}

/** Виконує fn у транзакції BEGIN IMMEDIATE (блокує паралельних письменників). */
export function tx<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw e;
  }
}

export function createSchemaForTests(db: DB) {
  db.exec(SCHEMA);
}
