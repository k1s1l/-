import type { DB } from './db.ts';
import type { Category, Item, Level } from './types.ts';

export interface ItemRow {
  id: number;
  category: Category;
  name: string;
  brand: string;
  description: string;
  level_min: number;
  level_max: number;
  size_value: number | null;
  size_label: string | null;
  weight_min: number | null;
  weight_max: number | null;
  flex: number | null;
  price_per_day: number;
  is_demo: number;
}

export const toItem = (r: ItemRow): Item => ({
  id: r.id,
  category: r.category,
  name: r.name,
  brand: r.brand,
  description: r.description,
  levelMin: r.level_min as Level,
  levelMax: r.level_max as Level,
  sizeValue: r.size_value,
  sizeLabel: r.size_label,
  weightMin: r.weight_min,
  weightMax: r.weight_max,
  flex: r.flex,
  pricePerDay: r.price_per_day,
  isDemo: !!r.is_demo,
});

export function listItems(db: DB, category?: Category): Item[] {
  const rows = (
    category
      ? db.prepare('SELECT * FROM items WHERE category = ? ORDER BY name, size_value, size_label').all(category)
      : db.prepare('SELECT * FROM items ORDER BY category, name, size_value, size_label').all()
  ) as unknown as ItemRow[];
  return rows.map(toItem);
}

export function getItem(db: DB, id: number): Item | null {
  const r = db.prepare('SELECT * FROM items WHERE id = ?').get(id) as unknown as ItemRow | undefined;
  return r ? toItem(r) : null;
}

const CODE_PREFIX: Record<Category, string> = {
  ski: 'SKI',
  snowboard: 'SNB',
  ski_boots: 'SKB',
  snowboard_boots: 'SBB',
  helmet: 'HLM',
  poles: 'PLE',
  goggles: 'GGL',
  protection: 'PRT',
};

/** Створює n нових одиниць із унікальними кодами (SKI-0001 …). */
export function addUnits(db: DB, itemId: number, category: Category, n: number) {
  const prefix = CODE_PREFIX[category];
  const last = db
    .prepare(`SELECT code FROM units WHERE code LIKE ? ORDER BY CAST(SUBSTR(code, 5) AS INTEGER) DESC LIMIT 1`)
    .get(`${prefix}-%`) as unknown as { code: string } | undefined;
  let seq = last ? parseInt(last.code.slice(4), 10) : 0;
  const ins = db.prepare('INSERT INTO units (item_id, code) VALUES (?, ?)');
  for (let i = 0; i < n; i++) {
    seq++;
    ins.run(itemId, `${prefix}-${String(seq).padStart(4, '0')}`);
  }
}
