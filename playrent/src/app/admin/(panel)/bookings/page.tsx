import Link from 'next/link';
import { getDb } from '@/lib/db';
import { listBookings } from '@/lib/bookings';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { STATUSES, STATUS_LABEL, formatUAH, type BookingStatus } from '@/lib/types';
import { formatDateRange, todayISO } from '@/lib/dates';
import { formatPhone } from '@/lib/validation';

export const metadata = { title: 'Бронювання · Staff' };

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; today?: string }> }) {
  const sp = await searchParams;
  const status = (STATUSES as string[]).includes(sp.status ?? '') ? (sp.status as BookingStatus) : 'all';
  const today = sp.today === '1' ? todayISO() : undefined;
  const list = listBookings(getDb(), { q: sp.q, status, date: today });
  const href = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const m = { q: sp.q, status: status === 'all' ? undefined : status, today: sp.today, ...over };
    for (const [k, v] of Object.entries(m)) if (v) p.set(k, v);
    const s = p.toString();
    return `/admin/bookings${s ? '?' + s : ''}`;
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="h-display text-2xl md:text-3xl">Бронювання</h1>
        <span className="text-sm text-ink-500">Знайдено: <strong className="text-ink">{list.length}</strong></span>
      </div>

      <form className="flex gap-2" action="/admin/bookings">
        <input name="q" defaultValue={sp.q} placeholder="Пошук: прізвище, телефон або номер PR-…" className="input flex-1" aria-label="Пошук бронювань" />
        {status !== 'all' && <input type="hidden" name="status" value={status} />}
        {sp.today && <input type="hidden" name="today" value="1" />}
        <button className="btn btn-primary">Шукати</button>
      </form>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        <Link href={href({ today: sp.today ? undefined : '1' })} className={`whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-bold ${sp.today ? 'bg-signal text-white' : 'bg-white text-ink-600 ring-1 ring-ink/10'}`}>Сьогодні</Link>
        <span className="w-px bg-ink/10" />
        {(['all', ...STATUSES] as const).map((s) => (
          <Link key={s} href={href({ status: s === 'all' ? undefined : s })} className={`whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-bold ${status === s ? 'bg-ink text-white' : 'bg-white text-ink-600 ring-1 ring-ink/10 hover:ring-ink/30'}`}>
            {s === 'all' ? 'Усі' : STATUS_LABEL[s]}
          </Link>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="card p-10 text-center text-ink-500">Нічого не знайдено. Спробуйте змінити пошук або фільтр.</div>
      ) : (
        <ul className="space-y-2.5">
          {list.map((b) => (
            <li key={b.id}>
              <Link href={`/admin/bookings/${b.id}`} className="card flex flex-col gap-2 p-4 transition hover:-translate-y-0.5 hover:shadow-lift md:grid md:grid-cols-[110px_1.3fr_1.2fr_90px_auto] md:items-center md:gap-4">
                <span className="font-display text-[13px] font-bold tracking-wider text-ink-600">{b.code}</span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{b.lastName} {b.firstName}{b.people.length > 1 && <span className="ml-2 rounded-md bg-frost-100 px-1.5 py-0.5 align-middle text-[11px] font-bold text-ink-600">+{b.people.length - 1} · {b.people.length} осіб</span>}</span>
                  <span className="block text-[12.5px] text-ink-500">{formatPhone(b.phone)}</span>
                </span>
                <span className="text-[13px] text-ink-600">{formatDateRange(b.startDate, b.endDate)} · <strong>{b.pickupTime}</strong><span className="block text-ink-400">{b.people.length > 1 ? `${b.people.length} осіб · ` : ""}{b.items.length} поз.</span></span>
                <span className="font-bold md:text-right">{formatUAH(b.total)}</span>
                <StatusBadge status={b.status} className="w-fit md:justify-self-end" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
