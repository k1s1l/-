import type { Category, KitType } from '@/lib/types';
import type { CategoryRecommendation } from '@/lib/recommend';
import type { BookingView } from '@/lib/bookings';

export interface Person {
  id: string;
  role: string;
  firstName: string;
  lastName: string;
  heightCm: string;
  weightKg: string;
  footEu: string;
  level: 0 | 1 | 2 | 3;
  mode: 'kit' | 'custom';
  kitType: KitType;
  addons: Category[];
  customCats: Category[];
  picks: Partial<Record<Category, number>>;
}

export type GroupType = 'solo' | 'friend' | 'spouse' | 'child' | 'family' | 'friends';

export interface Preset {
  type: GroupType;
  label: string;
  hint: string;
  roles: string[];
  /** Чи підставляти спільне прізвище */
  sharedSurname: boolean;
}

export const PRESETS: Preset[] = [
  { type: 'solo', label: 'Я один / одна', hint: '1 особа', roles: ['Я'], sharedSurname: false },
  { type: 'friend', label: 'З другом / подругою', hint: '2 особи', roles: ['Я', 'Друг / подруга'], sharedSurname: false },
  { type: 'spouse', label: 'З дружиною / чоловіком', hint: '2 особи', roles: ['Я', 'Дружина / чоловік'], sharedSurname: true },
  { type: 'child', label: 'З сином / донькою', hint: '2 особи', roles: ['Я', 'Син / донька'], sharedSurname: true },
  { type: 'family', label: 'Сім’я', hint: '4 особи', roles: ['Тато', 'Мама', 'Син', 'Донька'], sharedSurname: true },
  { type: 'friends', label: 'Компанія друзів', hint: 'будь-яка кількість', roles: ['Я', 'Друг 2', 'Друг 3', 'Друг 4', 'Друг 5', 'Друг 6'], sharedSurname: false },
];

export const MAX_PEOPLE = 30;

let counter = 0;
export const newPerson = (role = ''): Person => ({
  id: `p${++counter}-${Math.random().toString(36).slice(2, 7)}`,
  role,
  firstName: '',
  lastName: '',
  heightCm: '',
  weightKg: '',
  footEu: '',
  level: 0,
  mode: 'kit',
  kitType: 'ski',
  addons: [],
  customCats: [],
  picks: {},
});

export interface WizardState {
  step: number;
  phone: string;
  groupType: GroupType;
  people: Person[];
  start: string;
  days: number;
  pickupTime: string;
  consent: boolean;
}

export type Recs = CategoryRecommendation[];

export interface Created {
  booking: BookingView;
  qr: string;
}

export const STEP_NAMES = ['Учасники', 'Спорядження', 'Підбір', 'Наявність', 'Бронювання'];

export const personLabel = (p: Person, i: number) =>
  [p.firstName, p.lastName].filter(Boolean).join(' ') || p.role || `Учасник ${i + 1}`;
