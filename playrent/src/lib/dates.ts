// Робота з датами у форматі YYYY-MM-DD (часовий пояс курорту — Europe/Kyiv).

const TZ = 'Europe/Kyiv';

export function todayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts; // en-CA => YYYY-MM-DD
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export const isISODate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));

export function formatDateUk(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', weekday: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

export function formatDateRange(start: string, end: string): string {
  return start === end ? formatDateUk(start) : `${formatDateUk(start)} — ${formatDateUk(end)}`;
}

export function daysWord(n: number): string {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return `${n} день`;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return `${n} дні`;
  return `${n} днів`;
}

/** Години роботи прокату (демо) та слоти видачі по 30 хв. */
export const PICKUP_SLOTS: string[] = (() => {
  const out: string[] = [];
  for (let h = 8; h <= 15; h++) {
    out.push(`${String(h).padStart(2, '0')}:00`);
    out.push(`${String(h).padStart(2, '0')}:30`);
  }
  return out;
})();
/** Максимум бронювань на один слот видачі — захист від черг. */
export const SLOT_CAPACITY = 6;
export const MAX_DAYS = 14;
export const MAX_PEOPLE = 30;
export const MAX_ADVANCE_DAYS = 120;
