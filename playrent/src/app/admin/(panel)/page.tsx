import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getStats, listBookings } from '@/lib/bookings';
import { listInventory } from '@/lib/inventory-admin';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CATEGORY_LABEL, STATUSES, STATUS_LABEL, formatUAH } from '@/lib/types';
import { formatDateUk } from '@/lib/dates';

export const metadata = { title: 'Огляд · Staff' };

function Stat({ label, value, sub, dark = false }: { label: string; value: string | number; sub?: string; dark?: boolean }) {
  return (
    <div className={`rounded-3xl p-5 ${dark ? 'bg-ink text-white shadow-lift' : 'card'}`}>
      <p className={`text-[12px] font-bold uppercase tracking-[.12em] ${dark ? 'text-frost-300' : 'text-ink-500'}`}>{label}</p>
      <p className="h-display mt-3 text-4xl leading-none" data-testid={`stat-${label}`}>{value}</p>
      {sub && <p className={`mt-2 text-[12.5px] ${dark ? 'text-frost-200/80' : 'text-ink-400'}`}>{sub}</p>}
    </div>
  );
}

export default function Dashboard() {
  const db = getDb();
  const st = getStats(db);
  const queue = listBookings(db, { date: st.today }).filter((b) => b.startDate === st.today && ['pending', 'confirmed', 'ready'].includes(b.status)).sort((a, b) => a.pickupTime.localeCompare(b.pickupTime));
  const inv = listInventory(db);
  const lowByCat = Object.entries(
    inv.reduce<Record<string, { free: number; total: number }>>((acc, r) => {
      const a = (acc[r.item.category] ??= { free: 0, total: 0 });
      a.free += r.free; a.total += r.total;
      return acc;
    }, {}),
  );
  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">{formatDateUk(st.today)}</p>
        <h1 className="h-display mt-1 text-2xl md:text-3xl">Огляд зміни</h1>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat dark label="Бронювань сьогодні" value={st.todayBookings} sub="видача на сьогодні" />
        <Stat label="Очікують відвідувачів" value={st.waiting} sub="ще не отримали комплект" />
        <Stat label="Видано комплектів" value={st.issued} sub="зараз на руках" />
        <Stat label="Вільного обладнання" value={st.freeUnits} sub={`з ${st.totalUnits} одиниць сьогодні`} />
        <Stat label="Виручка (демо)" value={formatUAH(st.revenueToday)} sub={`всього ${formatUAH(st.revenueTotal)}`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-ink/[.07] p-5">
            <h2 className="font-bold">Черга видачі на сьогодні</h2>
            <Link href="/admin/bookings" className="text-sm font-semibold text-ink-600 hover:text-ink">Усі бронювання →</Link>
          </div>
          {queue.length === 0 ? <p className="p-6 text-sm text-ink-500">На сьогодні очікуваних видач немає.</p> : (
            <ul className="divide-y divide-ink/[.06]">
              {queue.map((b) => (
                <li key={b.id}>
                  <Link href={`/admin/bookings/${b.id}`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-frost-50">
                    <span className="h-display w-16 shrink-0 text-lg">{b.pickupTime}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{b.lastName} {b.firstName}</span>
                      <span className="block truncate text-[12.5px] text-ink-500">{b.code} · {b.items.length} поз.</span>
                    </span>
                    <StatusBadge status={b.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="font-bold">Бронювання за статусами</h2>
            <ul className="mt-3 space-y-2.5">
              {STATUSES.map((s) => (
                <li key={s} className="flex items-center justify-between text-sm"><span className="text-ink-600">{STATUS_LABEL[s]}</span><span className="font-bold">{st.byStatus[s]}</span></li>
              ))}
            </ul>
          </section>
          <section className="card p-5">
            <h2 className="font-bold">Склад сьогодні</h2>
            <ul className="mt-3 space-y-3">
              {lowByCat.map(([cat, v]) => (
                <li key={cat}>
                  <div className="flex justify-between text-[13px]"><span className="text-ink-600">{CATEGORY_LABEL[cat as keyof typeof CATEGORY_LABEL]}</span><span className="font-bold">{v.free}<span className="font-medium text-ink-400"> / {v.total}</span></span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-frost-100"><div className="h-full rounded-full bg-ink-600" style={{ width: `${v.total ? (v.free / v.total) * 100 : 0}%` }} /></div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
