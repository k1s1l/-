import type { Category, KitType } from '@/lib/types';
import type { CategoryRecommendation } from '@/lib/recommend';
import type { BookingView } from '@/lib/bookings';

export interface CustomerForm {
  firstName: string;
  lastName: string;
  phone: string;
  heightCm: string;
  weightKg: string;
  footEu: string;
  level: 0 | 1 | 2 | 3;
}

export interface WizardState {
  step: number;
  customer: CustomerForm;
  mode: 'kit' | 'custom';
  kitType: KitType;
  addons: Category[];
  customCats: Category[];
  start: string;
  days: number;
  pickupTime: string;
  picks: Partial<Record<Category, number>>;
  consent: boolean;
}

export const emptyCustomer: CustomerForm = { firstName: '', lastName: '', phone: '', heightCm: '', weightKg: '', footEu: '', level: 0 };

export type Recs = CategoryRecommendation[];

export interface Created {
  booking: BookingView;
  qr: string;
}

export const STEP_NAMES = ['Дані', 'Спорядження', 'Підбір', 'Наявність', 'Бронювання'];
