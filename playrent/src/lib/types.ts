// Спільні типи та довідники предметної області PLAY RENT.

export type Category =
  | 'ski'
  | 'snowboard'
  | 'ski_boots'
  | 'snowboard_boots'
  | 'helmet'
  | 'poles'
  | 'goggles'
  | 'protection';

export const CATEGORIES: Category[] = [
  'ski',
  'snowboard',
  'ski_boots',
  'snowboard_boots',
  'helmet',
  'poles',
  'goggles',
  'protection',
];

export const CATEGORY_LABEL: Record<Category, string> = {
  ski: 'Гірські лижі',
  snowboard: 'Сноуборд',
  ski_boots: 'Гірськолижні черевики',
  snowboard_boots: 'Сноубордичні черевики',
  helmet: 'Шолом',
  poles: 'Гірськолижні палиці',
  goggles: 'Маска',
  protection: 'Захисне спорядження',
};

export const CATEGORY_SHORT: Record<Category, string> = {
  ski: 'Лижі',
  snowboard: 'Сноуборд',
  ski_boots: 'Черевики лижні',
  snowboard_boots: 'Черевики борд',
  helmet: 'Шолом',
  poles: 'Палиці',
  goggles: 'Маска',
  protection: 'Захист',
};

/** Одиниця виміру розміру для кожної категорії. */
export const SIZE_UNIT: Record<Category, string> = {
  ski: 'см',
  snowboard: 'см',
  ski_boots: 'EU',
  snowboard_boots: 'EU',
  helmet: '',
  poles: 'см',
  goggles: '',
  protection: '',
};

export type Level = 1 | 2 | 3;
export const LEVEL_LABEL: Record<Level, string> = {
  1: 'Початківець',
  2: 'Середній',
  3: 'Досвідчений',
};
export const LEVEL_HINT: Record<Level, string> = {
  1: 'Перші кроки або кілька днів на схилі',
  2: 'Впевнено їжджу по червоних трасах',
  3: 'Кататися швидко та агресивно',
};

export type KitType = 'ski' | 'snowboard';
/** Категорії у повному комплекті. */
export const FULL_KIT: Record<KitType, Category[]> = {
  ski: ['ski', 'ski_boots', 'poles', 'helmet'],
  snowboard: ['snowboard', 'snowboard_boots', 'helmet'],
};
export const KIT_LABEL: Record<KitType, string> = {
  ski: 'Гірські лижі',
  snowboard: 'Сноуборд',
};

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'ready'
  | 'issued'
  | 'returned'
  | 'cancelled';

export const STATUSES: BookingStatus[] = [
  'pending',
  'confirmed',
  'ready',
  'issued',
  'returned',
  'cancelled',
];

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending: 'Очікує підтвердження',
  confirmed: 'Підтверджено',
  ready: 'Готове до видачі',
  issued: 'Видано',
  returned: 'Повернуто',
  cancelled: 'Скасовано',
};

/** Статуси, за яких одиниці обладнання зарезервовані/зайняті. */
export const HOLDING_STATUSES: BookingStatus[] = ['pending', 'confirmed', 'ready', 'issued'];
export const isHolding = (s: BookingStatus) => HOLDING_STATUSES.includes(s);

export interface Item {
  id: number;
  category: Category;
  name: string;
  brand: string;
  description: string;
  levelMin: Level;
  levelMax: Level;
  sizeValue: number | null;
  sizeLabel: string | null;
  weightMin: number | null;
  weightMax: number | null;
  flex: number | null;
  pricePerDay: number;
  isDemo: boolean;
}

export const formatUAH = (n: number) =>
  new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(n) + ' ₴';

export function sizeText(category: Category, sizeValue: number | null, sizeLabel: string | null): string {
  if (sizeLabel) return sizeLabel;
  if (sizeValue == null) return '—';
  const unit = SIZE_UNIT[category];
  return `${String(sizeValue).replace('.', ',')}${unit ? ' ' + unit : ''}`;
}
