// Алгоритм підбору спорядження. Чиста функція без доступу до БД — легко тестується.
//
// ВАЖЛИВО: результат — це ПОПЕРЕДНЯ рекомендація, а не гарантія безпеки.
// Остаточний підбір і налаштування кріплень (DIN) виконує інструктор/співробітник прокату.

import type { Category, Item, Level } from './types.ts';

export interface UserParams {
  heightCm: number;
  weightKg: number;
  footEu: number;
  level: Level;
}

export type Grade = 'best' | 'good' | 'possible' | 'poor';

export interface Fit {
  score: number; // 0..100
  grade: Grade;
  reasons: string[]; // чому підходить
  warnings: string[]; // на що звернути увагу
}

export const GRADE_LABEL: Record<Grade, string> = {
  best: 'Найкращий вибір',
  good: 'Підходить',
  possible: 'Можливо, потрібна консультація',
  poor: 'Не рекомендовано',
};

export const SIZE_LADDER = ['XS', 'S', 'M', 'L', 'XL'] as const;

/** Орієнтовний розмір шолома/захисту за зростом (точний розмір підтверджує співробітник). */
export function sizeLabelFor(heightCm: number, weightKg: number): (typeof SIZE_LADDER)[number] {
  let idx = heightCm < 130 ? 0 : heightCm < 155 ? 1 : heightCm < 172 ? 2 : heightCm < 186 ? 3 : 4;
  // Корекція за вагою: дуже легкі/важкі — на розмір убік.
  const ideal = heightCm - 105;
  if (weightKg > ideal + 22 && idx < 4) idx++;
  if (weightKg < ideal - 22 && idx > 0) idx--;
  return SIZE_LADDER[idx];
}

export interface Target {
  /** Короткий опис цілі для UI, напр. «150–165 см». */
  text: string;
  lo?: number;
  hi?: number;
  ideal?: number | string;
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** Ідеальна вага для зросту (грубий орієнтир для корекції довжини). */
const refWeight = (h: number) => h - 100;

/** Довжина лиж: діапазон залежно від рівня + корекція на вагу. */
export function skiLengthTarget(u: UserParams): Target {
  const off: Record<Level, [number, number]> = { 1: [25, 12], 2: [15, 5], 3: [10, -3] };
  let [lo, hi] = [u.heightCm - off[u.level][0], u.heightCm - off[u.level][1]];
  const delta = u.weightKg - refWeight(u.heightCm);
  const shift = delta > 15 ? 5 : delta < -15 ? -5 : 0;
  lo += shift;
  hi += shift;
  return { text: `${Math.round(lo)}–${Math.round(hi)} см`, lo, hi };
}

export function snowboardLengthTarget(u: UserParams): Target {
  const off: Record<Level, [number, number]> = { 1: [28, 18], 2: [22, 12], 3: [18, 8] };
  let [lo, hi] = [u.heightCm - off[u.level][0], u.heightCm - off[u.level][1]];
  const delta = u.weightKg - refWeight(u.heightCm);
  const shift = delta > 15 ? 3 : delta < -15 ? -3 : 0;
  lo += shift;
  hi += shift;
  return { text: `${Math.round(lo)}–${Math.round(hi)} см`, lo, hi };
}

export function polesTarget(u: UserParams): Target {
  const ideal = Math.round((u.heightCm * 0.7) / 5) * 5;
  return { text: `≈ ${ideal} см`, ideal, lo: ideal - 5, hi: ideal + 5 };
}

/** Орієнтовна жорсткість (flex) черевиків за рівнем і вагою. */
export function flexTarget(u: UserParams, category: 'ski_boots' | 'snowboard_boots'): Target {
  if (category === 'snowboard_boots') {
    // шкала 2..9 (м'які → жорсткі)
    const base: Record<Level, number> = { 1: 3, 2: 5, 3: 7 };
    const w = u.weightKg > 90 ? 1 : u.weightKg < 55 ? -1 : 0;
    const ideal = clamp(base[u.level] + w, 2, 9);
    return { text: `${ideal - 1}–${ideal + 1} з 10`, lo: ideal - 1, hi: ideal + 1, ideal };
  }
  const base: Record<Level, number> = { 1: 70, 2: 90, 3: 110 };
  const w = u.weightKg > 95 ? 10 : u.weightKg < 55 ? -10 : 0;
  const ideal = clamp(base[u.level] + w, 60, 130);
  return { text: `${ideal - 15}–${ideal + 15}`, lo: ideal - 15, hi: ideal + 15, ideal };
}

export function targetFor(u: UserParams, category: Category): Target {
  switch (category) {
    case 'ski':
      return skiLengthTarget(u);
    case 'snowboard':
      return snowboardLengthTarget(u);
    case 'ski_boots':
    case 'snowboard_boots':
      return { text: `${String(u.footEu).replace('.', ',')} EU`, ideal: u.footEu, lo: u.footEu - 0.5, hi: u.footEu + 0.5 };
    case 'poles':
      return polesTarget(u);
    case 'helmet':
    case 'protection': {
      const l = sizeLabelFor(u.heightCm, u.weightKg);
      return { text: `розмір ${l}`, ideal: l };
    }
    case 'goggles':
      return { text: u.heightCm < 150 ? 'дитячі / юніорські' : 'дорослі', ideal: u.heightCm < 150 ? 'Junior' : 'Adult' };
  }
}

function gradeOf(score: number): Grade {
  return score >= 85 ? 'best' : score >= 65 ? 'good' : score >= 40 ? 'possible' : 'poor';
}

/** Штраф за вихід значення за межі [lo, hi]. */
const outside = (v: number, lo: number, hi: number) => (v < lo ? lo - v : v > hi ? v - hi : 0);

export function fitItem(u: UserParams, item: Item): Fit {
  let score = 100;
  const reasons: string[] = [];
  const warnings: string[] = [];
  let hardFail = false;

  const cat = item.category;

  // --- 1. Розмір ---
  if (cat === 'ski' || cat === 'snowboard') {
    const t = cat === 'ski' ? skiLengthTarget(u) : snowboardLengthTarget(u);
    if (item.sizeValue != null) {
      const d = outside(item.sizeValue, t.lo!, t.hi!);
      if (d === 0) reasons.push(`Довжина ${item.sizeValue} см підходить до зросту`);
      else {
        score -= Math.min(60, d * 3.5);
        warnings.push(`Довжина ${item.sizeValue} см ${item.sizeValue < t.lo! ? 'коротша' : 'довша'} за орієнтир (${t.text})`);
        if (d > 15) hardFail = true;
      }
    }
  } else if (cat === 'ski_boots' || cat === 'snowboard_boots') {
    if (item.sizeValue != null) {
      const d = Math.abs(item.sizeValue - u.footEu);
      if (d <= 0.5) reasons.push(`Розмір ${String(item.sizeValue).replace('.', ',')} EU відповідає вашій нозі`);
      else if (d <= 1) {
        score -= 28;
        warnings.push('Розмір відрізняється на ~1 EU — потрібна примірка співробітником');
      } else {
        score -= 70;
        hardFail = true;
        warnings.push('Розмір ботинка не відповідає розміру ноги');
      }
    }
  } else if (cat === 'poles') {
    const t = polesTarget(u);
    if (item.sizeValue != null) {
      const d = Math.abs(item.sizeValue - (t.ideal as number));
      if (d <= 2.5) reasons.push(`Довжина ${item.sizeValue} см ≈ ${t.ideal} см за вашим зростом`);
      else if (d <= 7.5) {
        score -= 22;
        warnings.push(`Орієнтовна довжина палиць — ${t.ideal} см`);
      } else {
        score -= 55;
        hardFail = true;
        warnings.push('Палиці надто короткі або надто довгі');
      }
    }
  } else if (cat === 'helmet' || cat === 'protection') {
    const want = sizeLabelFor(u.heightCm, u.weightKg);
    if (item.sizeLabel) {
      const d = Math.abs(SIZE_LADDER.indexOf(item.sizeLabel as never) - SIZE_LADDER.indexOf(want));
      if (d === 0) reasons.push(`Розмір ${item.sizeLabel} відповідає вашому зросту`);
      else if (d === 1) {
        score -= 30;
        warnings.push(`Орієнтовний розмір — ${want}; точний підтвердить співробітник`);
      } else {
        score -= 65;
        hardFail = true;
        warnings.push('Розмір, імовірно, не підходить');
      }
    }
  } else if (cat === 'goggles') {
    const want = u.heightCm < 150 ? 'Junior' : 'Adult';
    if (item.sizeLabel && item.sizeLabel !== want) {
      score -= 70;
      hardFail = true;
      warnings.push(want === 'Junior' ? 'Потрібна дитяча/юніорська маска' : 'Потрібна доросла маска');
    } else reasons.push('Розмір маски підходить');
  }

  // --- 2. Вага (лижі, сноуборд) ---
  if ((cat === 'ski' || cat === 'snowboard') && item.weightMin != null && item.weightMax != null) {
    const d = outside(u.weightKg, item.weightMin, item.weightMax);
    if (d === 0) reasons.push(`Вага ${u.weightKg} кг в межах ${item.weightMin}–${item.weightMax} кг`);
    else {
      score -= Math.min(55, d * 3);
      warnings.push(`Ваша вага ${u.weightKg} кг поза рекомендованим діапазоном ${item.weightMin}–${item.weightMax} кг`);
      if (d > 12) hardFail = true;
    }
  }

  // --- 3. Жорсткість черевиків ---
  if ((cat === 'ski_boots' || cat === 'snowboard_boots') && item.flex != null) {
    const t = flexTarget(u, cat);
    const d = outside(item.flex, t.lo!, t.hi!);
    const scale = cat === 'ski_boots' ? 1 : 12; // різна шкала
    if (d === 0) reasons.push('Жорсткість відповідає рівню та вазі');
    else {
      score -= Math.min(30, d * scale * (cat === 'ski_boots' ? 0.9 : 1));
      warnings.push(
        item.flex < t.lo!
          ? 'Може бути занадто м’яким для вашого рівня/ваги'
          : 'Може бути занадто жорстким для вашого рівня/ваги',
      );
    }
  }

  // --- 4. Рівень катання ---
  if (cat === 'ski' || cat === 'snowboard') {
    if (u.level < item.levelMin) {
      score -= 32 * (item.levelMin - u.level);
      warnings.push('Модель розрахована на досвідченіших райдерів');
    } else if (u.level > item.levelMax) {
      score -= 18 * (u.level - item.levelMax);
      warnings.push('Модель простіша за ваш рівень — менше стабільності на швидкості');
    } else reasons.push('Підходить для вашого рівня катання');
  }

  score = Math.round(clamp(score, 0, 100));
  let grade = gradeOf(score);
  if (hardFail && grade !== 'poor') grade = 'poor';
  return { score, grade, reasons, warnings };
}

/** Загальне застереження, яке показується у UI та в підтвердженні. */
export const FIT_DISCLAIMER =
  'Підбір — попередня рекомендація на основі ваших даних. Вона не є гарантією безпеки. ' +
  'Остаточний підбір, примірку та налаштування кріплень виконує співробітник прокату перед видачею.';
