import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getBookingById } from '@/lib/bookings';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusActions } from '@/components/admin/StatusActions';
import { EquipIcon } from '@/components/art/EquipIcon';
import { LevelMark } from '@/components/art/Level';
import { CATEGORY_LABEL, LEVEL_LABEL, formatUAH } from '@/lib/types';
import { daysWord, formatDateRange } from '@/lib/dates';
import { formatPhone } from '@/lib/validation';

export const metadata = { title: 'Бронювання · Staff' };

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = getBookingById(getDb(), Number(id));
  if (!b) notFound();
  return (
    <div className="space-y-6">
      <Link href="/admin/bookings" className="text-sm font-semibold text-ink-500 hover:text-ink">← Усі бронювання</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-sm font-bold tracking-widest text-ink-500" data-testid="admin-code">{b.code}</p>
          <h1 className="h-display mt-1 text-2xl md:text-3xl">{b.lastName} {b.firstName}</h1>
          <p className="mt-1 text-sm text-ink-500">Створено {b.createdAt.slice(0, 16).replace('T', ' ')} UTC{b.isDemo ? ' · демо-дані' : ''}</p>
        </div>
        <StatusBadge status={b.status} className="!text-sm" />
      </div>

      <StatusActions id={b.id} status={b.status} note={b.staffNote} />

      <div className="grid gap-6 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="eyebrow">Контакт</h2>
          <dl className="mt-4 space-y-3 text-[14.5px]">
            {[
              ['Телефон', <a key="p" href={`tel:${b.phone}`} className="font-semibold text-ink-700 underline decoration-frost-300 underline-offset-4">{formatPhone(b.phone)}</a>],
              ['Учасників', <span key="n" data-testid="people-count">{b.people.length}</span>],
              ['Позицій спорядження', b.items.length],
            ].map(([k, v]) => (
              <div key={String(k)} className="flex justify-between gap-4 border-b border-ink/[.05] pb-3 last:border-0 last:pb-0"><dt className="text-ink-500">{k}</dt><dd className="font-semibold">{v}</dd></div>
            ))}
          </dl>
        </section>
        <section className="card p-5">
          <h2 className="eyebrow">Оренда</h2>
          <dl className="mt-4 space-y-3 text-[14.5px]">
            {[
              ['Період', formatDateRange(b.startDate, b.endDate)],
              ['Тривалість', daysWord(b.days)],
              ['Час видачі', b.pickupTime],
              ['Вартість', formatUAH(b.total)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-ink/[.05] pb-3 last:border-0 last:pb-0"><dt className="text-ink-500">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
            ))}
          </dl>
        </section>
      </div>

      {b.people.map((p, idx) => (
        <section key={p.id} className="card overflow-hidden" data-testid="person">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/[.06] p-5 pb-4">
            <div>
              <p className="eyebrow">Учасник {idx + 1}{p.role ? ` · ${p.role}` : ''}</p>
              <h2 className="mt-1 text-lg font-bold">{p.lastName} {p.firstName}</h2>
            </div>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-600">
              <span>{p.heightCm} см</span><span>{p.weightKg} кг</span><span>нога {String(p.footEu).replace('.', ',')} EU</span>
              <span className="inline-flex items-center gap-1.5"><LevelMark level={p.level} className="h-3.5 w-3.5" />{LEVEL_LABEL[p.level]}</span>
            </p>
          </div>
          <ul className="divide-y divide-ink/[.06]">
            {p.items.map((i) => (
              <li key={i.id} className="flex items-center gap-4 px-5 py-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-frost-100 text-ink-700"><EquipIcon category={i.category} className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] text-ink-500">{CATEGORY_LABEL[i.category]}</span>
                  <span className="block truncate font-semibold">{i.name} <span className="text-ink-500">· {i.sizeText}</span></span>
                </span>
                <span className="text-right">
                  <span className="block rounded-lg bg-ink px-2 py-1 font-display text-[11px] font-bold tracking-wider text-white" data-testid="unit-code">{i.unitCode ?? 'немає одиниці'}</span>
                  <span className="mt-1 block text-[12px] text-ink-400">{formatUAH(i.pricePerDay)}/день</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="rounded-2xl bg-frost-50 p-4 text-[12.5px] text-ink-600">Перед видачею перевірте розмір кожного учасника на місці та налаштуйте кріплення. Підбір сервісу — лише попередня рекомендація.</p>
    </div>
  );
}
