import { z } from 'zod';
import { CATEGORIES } from './types.ts';
import { MAX_DAYS, MAX_PEOPLE, PICKUP_SLOTS, isISODate } from './dates.ts';

/** Нормалізує український номер до формату +380XXXXXXXXX або повертає null. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[^\d+]/g, '');
  const digits = d.replace(/\D/g, '');
  let national: string | null = null;
  if (digits.length === 12 && digits.startsWith('380')) national = digits.slice(2);
  else if (digits.length === 10 && digits.startsWith('0')) national = digits;
  else if (digits.length === 9) national = '0' + digits;
  if (!national) return null;
  return '+38' + national;
}

export function formatPhone(p: string): string {
  const m = p.match(/^\+38(\d{3})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+38 (${m[1]}) ${m[2]}-${m[3]}-${m[4]}` : p;
}

const nameRe = /^[\p{L}][\p{L}\s'’ʼ-]*$/u;
const name = (label: string) =>
  z
    .string({ error: `${label}: обов’язкове поле` })
    .trim()
    .min(2, `${label}: щонайменше 2 символи`)
    .max(40, `${label}: надто довге`)
    .regex(nameRe, `${label}: лише літери`);

export const customerSchema = z.object({
  firstName: name('Імʼя'),
  lastName: name('Прізвище'),
  phone: z
    .string({ error: 'Вкажіть номер телефону' })
    .transform((v, ctx) => {
      const p = normalizePhone(v);
      if (!p) {
        ctx.addIssue({ code: 'custom', message: 'Невірний номер. Формат: +380 XX XXX XX XX' });
        return z.NEVER;
      }
      return p;
    }),
  heightCm: z.coerce.number({ error: 'Вкажіть зріст' }).int('Зріст — ціле число').min(90, 'Зріст від 90 см').max(220, 'Зріст до 220 см'),
  weightKg: z.coerce.number({ error: 'Вкажіть вагу' }).int('Вага — ціле число').min(15, 'Вага від 15 кг').max(180, 'Вага до 180 кг'),
  footEu: z.coerce
    .number({ error: 'Вкажіть розмір ноги' })
    .min(25, 'Розмір від 25 EU')
    .max(52, 'Розмір до 52 EU')
    .refine((v) => Math.round(v * 2) === v * 2, 'Розмір — з кроком 0,5'),
  level: z.coerce.number().int().min(1, 'Оберіть рівень').max(3, 'Оберіть рівень'),
});

export const rentalSchema = z.object({
  startDate: z.string().refine(isISODate, 'Невірна дата'),
  days: z.coerce.number().int().min(1, 'Від 1 дня').max(MAX_DAYS, `Не більше ${MAX_DAYS} днів`),
  pickupTime: z.string().refine((v) => PICKUP_SLOTS.includes(v), 'Оберіть час із доступних'),
});

/** Параметри людини (без телефону — телефон один на групу). */
export const personSchema = customerSchema.omit({ phone: true });
const phoneSchema = customerSchema.shape.phone;

export const bookingInputSchema = z.object({
  phone: phoneSchema,
  groupType: z.string().max(20).optional(),
  people: z
    .array(
      personSchema.extend({
        role: z.string().max(30).optional(),
        itemIds: z.array(z.coerce.number().int().positive()).min(1, 'Оберіть спорядження для кожного учасника').max(CATEGORIES.length),
      }),
    )
    .min(1, 'Додайте хоча б одного учасника')
    .max(MAX_PEOPLE, `Не більше ${MAX_PEOPLE} учасників`),
  rental: rentalSchema,
});
export type BookingInput = z.infer<typeof bookingInputSchema>;

export const periodSchema = z.object({
  start: z.string().refine(isISODate, 'Невірна дата'),
  days: z.coerce.number().int().min(1).max(MAX_DAYS),
});

export const recommendSchema = z.object({
  people: z
    .array(
      z.object({
        customer: customerSchema.pick({ heightCm: true, weightKg: true, footEu: true, level: true }),
        categories: z.array(z.enum(CATEGORIES as [string, ...string[]])).min(1),
      }),
    )
    .min(1)
    .max(MAX_PEOPLE),
  start: z.string().refine(isISODate),
  days: z.coerce.number().int().min(1).max(MAX_DAYS),
});

export const itemInputSchema = z
  .object({
    category: z.enum(CATEGORIES as [string, ...string[]]),
    name: z.string().trim().min(2, 'Вкажіть назву').max(80),
    brand: z.string().trim().max(40).default(''),
    description: z.string().trim().max(300).default(''),
    levelMin: z.coerce.number().int().min(1).max(3).default(1),
    levelMax: z.coerce.number().int().min(1).max(3).default(3),
    sizeValue: z.coerce.number().positive().max(300).nullable().optional(),
    sizeLabel: z.string().trim().max(12).nullable().optional(),
    weightMin: z.coerce.number().min(0).max(250).nullable().optional(),
    weightMax: z.coerce.number().min(0).max(250).nullable().optional(),
    flex: z.coerce.number().int().min(1).max(200).nullable().optional(),
    pricePerDay: z.coerce.number().int().min(0, 'Ціна ≥ 0').max(100000),
    quantity: z.coerce.number().int().min(0).max(500),
  })
  .refine((v) => v.levelMin <= v.levelMax, { message: 'Мін. рівень більший за макс.', path: ['levelMin'] })
  .refine((v) => v.weightMin == null || v.weightMax == null || v.weightMin <= v.weightMax, {
    message: 'Мін. вага більша за макс.',
    path: ['weightMin'],
  });
export type ItemInput = z.infer<typeof itemInputSchema>;

export const statusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'ready', 'issued', 'returned', 'cancelled']),
  staffNote: z.string().max(500).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Невірний email'),
  password: z.string().min(1, 'Введіть пароль').max(200),
});

export function zodMessage(e: z.ZodError): { message: string; fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  for (const i of e.issues) {
    const key = i.path.join('.');
    if (!fields[key]) fields[key] = i.message;
  }
  return { message: e.issues[0]?.message ?? 'Невірні дані', fields };
}
