// Підбір з урахуванням реального інвентарю: поєднує алгоритм fitItem з наявністю у БД.

import type { DB } from './db.ts';
import { getAvailability } from './availability.ts';
import { listItems } from './inventory.ts';
import { fitItem, targetFor, type Fit, type Target, type UserParams } from './matching.ts';
import type { Category, Item } from './types.ts';

export interface Candidate {
  item: Item;
  fit: Fit;
  free: number; // вільних одиниць цієї позиції на період
  total: number;
  /** Скільки вільних одиниць цього ж розміру у всій категорії (усі моделі). */
  sameSizeFree: number;
}

export interface CategoryRecommendation {
  category: Category;
  target: Target;
  candidates: Candidate[];
  /** true, якщо жодна позиція не пройшла за розміром/параметрами. */
  noFit: boolean;
}

export function recommend(
  db: DB,
  user: UserParams,
  categories: Category[],
  start: string,
  end: string,
): CategoryRecommendation[] {
  const avail = getAvailability(db, start, end);
  return categories.map((category) => {
    const items = listItems(db, category);
    const all: Candidate[] = items.map((item) => {
      const a = avail.get(item.id);
      return { item, fit: fitItem(user, item), free: a?.free ?? 0, total: a?.total ?? 0, sameSizeFree: 0 };
    });
    for (const c of all) {
      c.sameSizeFree = all
        .filter((o) => o.item.sizeValue === c.item.sizeValue && o.item.sizeLabel === c.item.sizeLabel)
        .reduce((s, o) => s + o.free, 0);
    }
    const good = all.filter((c) => c.fit.grade !== 'poor');
    const pool = good.length ? good : [...all].sort((a, b) => b.fit.score - a.fit.score).slice(0, 2);
    pool.sort((a, b) => b.fit.score - a.fit.score || b.free - a.free || a.item.pricePerDay - b.item.pricePerDay);
    return { category, target: targetFor(user, category), candidates: pool.slice(0, 4), noFit: good.length === 0 };
  });
}
