import type { BookingView } from './bookings.ts';

/** Публічне подання бронювання: без телефону та антропометричних даних (приватність). */
export function publicBooking(b: BookingView) {
  return {
    code: b.code,
    status: b.status,
    firstName: b.firstName,
    startDate: b.startDate,
    endDate: b.endDate,
    days: b.days,
    pickupTime: b.pickupTime,
    total: b.total,
    isDemo: b.isDemo,
    items: b.items.map((i) => ({ category: i.category, name: i.name, sizeText: i.sizeText })),
    people: b.people.map((p) => ({
      name: p.firstName + (b.people.length > 1 ? ` ${p.lastName[0]}.` : ''),
      role: p.role,
      items: p.items.map((i) => ({ category: i.category, name: i.name, sizeText: i.sizeText })),
    })),
  };
}
export type PublicBooking = ReturnType<typeof publicBooking>;
