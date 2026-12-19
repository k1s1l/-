'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api-client';
import { PeriodPicker } from './PeriodPicker';
import { addDays, formatDateRange, daysWord } from '@/lib/dates';
import { calcPrice } from '@/lib/pricing';
import { CATEGORY_LABEL, LEVEL_LABEL, formatUAH, sizeText, type Category } from '@/lib/types';
import { formatPhone, normalizePhone } from '@/lib/validation';
import { personLabel, type Recs, type WizardState } from './state';
import { Spinner } from '@/components/ui/Field';

interface Slot { time: string; taken: number; full: boolean }

export function StepBooking({
  s, recsByPerson, onChange, error, slotRefresh,
}: { s: WizardState; recsByPerson: (Recs | null)[]; onChange: (p: Partial<WizardState>) => void; error: string; slotRefresh: number }) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotErr, setSlotErr] = useState('');

  useEffect(() => {
    let alive = true;
    setSlots(null);
    api<{ slots: Slot[] }>(`/api/slots?date=${s.start}`).then((r) => {
      if (!alive) return;
      if (r.ok) { setSlots(r.data.slots); setSlotErr(''); }
      else setSlotErr(r.error.message);
    });
    return () => { alive = false; };
  }, [s.start, slotRefresh]);

  // Якщо обраний слот став повним — скидаємо
  useEffect(() => {
    if (slots && s.pickupTime && slots.find((x) => x.time === s.pickupTime)?.full) onChange({ pickupTime: '' });
  }, [slots]); // eslint-disable-line react-hooks/exhaustive-deps

  const perPerson = s.people.map((p, pi) =>
    (recsByPerson[pi] ?? []).flatMap((r) => {
      const c = r.candidates.find((x) => x.item.id === p.picks[r.category]);
      return c ? [{ cat: r.category as Category, c }] : [];
    }),
  );
  const price = calcPrice(perPerson.flat().map((x) => x.c.item.pricePerDay), s.days);
  const phone = normalizePhone(s.phone);

  return (
    <div className="space-y-6">
      <header>
        <h2 className="h-display text-2xl md:text-3xl">Бронювання</h2>
        <p className="mt-2 text-ink-500">Оберіть дату, час отримання та перевірте всі дані.</p>
      </header>

      <PeriodPicker start={s.start} days={s.days} onChange={(p) => onChange({ ...(p.start ? { start: p.start, pickupTime: '' } : {}), ...(p.days ? { days: p.days } : {}) })} />

      <section>
        <div className="mb-2 flex items-end justify-between">
          <h3 className="label !mb-0">Час отримання</h3>
          <span className="text-[12px] text-ink-400">слоти по 30 хв — без черги</span>
        </div>
        {slotErr && <p className="err">{slotErr}</p>}
        {!slots && !slotErr && <div className="skeleton h-28 rounded-2xl" />}
        {slots && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="radiogroup" aria-label="Час отримання">
            {slots.map((sl) => {
              const on = s.pickupTime === sl.time;
              return (
                <button key={sl.time} type="button" role="radio" aria-checked={on} disabled={sl.full} onClick={() => onChange({ pickupTime: sl.time })}
                  className={`relative rounded-xl border py-2.5 text-[15px] font-bold transition ${on ? 'border-ink bg-ink text-white shadow-lift' : sl.full ? 'cursor-not-allowed border-ink/5 bg-ink/[.03] text-ink-300 line-through' : 'border-ink/12 bg-white hover:border-ink/40'}`}>
                  {sl.time}
                  {!sl.full && sl.taken > 0 && <span className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${sl.taken >= 4 ? 'bg-amber-500' : 'bg-frost-300'}`} />}
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-2 text-[12px] text-ink-400">Крапка — слот частково заповнений. Оберіть менш завантажений час, щоб отримати комплект швидше.</p>
      </section>

      <section className="card divide-y divide-ink/[.07] overflow-hidden">
        <div className="p-4 md:p-5">
          <h3 className="eyebrow">Контакт</h3>
          <p className="mt-1.5 font-bold">{phone ? formatPhone(phone) : s.phone}</p>
          <p className="text-sm text-ink-500">{s.people.length > 1 ? `Група: ${s.people.length} осіб` : 'Одна особа'}</p>
        </div>
        {s.people.map((p, pi) => (
          <div key={p.id} className="p-4 md:p-5">
            <h3 className="eyebrow">{s.people.length > 1 ? `Учасник ${pi + 1}${p.role ? ` · ${p.role}` : ''}` : 'Відвідувач і спорядження'}</h3>
            <p className="mt-1.5 font-bold">{personLabel(p, pi)}</p>
            <p className="text-[13px] text-ink-500">{p.heightCm} см · {p.weightKg} кг · нога {p.footEu} EU · {p.level ? LEVEL_LABEL[p.level] : ''}</p>
            <ul className="mt-2.5 space-y-2">
              {perPerson[pi].map(({ cat, c }) => (
                <li key={cat} className="flex items-baseline justify-between gap-3 text-[14.5px]">
                  <span><span className="text-ink-500">{CATEGORY_LABEL[cat]}:</span> <strong>{c.item.brand} {c.item.name}</strong> <span className="text-ink-500">({sizeText(cat, c.item.sizeValue, c.item.sizeLabel)})</span></span>
                  <span className="shrink-0 font-semibold">{formatUAH(c.item.pricePerDay)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="space-y-1.5 bg-frost-50 p-4 text-[14.5px] md:p-5">
          <Row k="Період" v={`${formatDateRange(s.start, addDays(s.start, s.days - 1))} · ${daysWord(s.days)}`} />
          <Row k="Отримання" v={s.pickupTime ? `${s.pickupTime}` : '— оберіть час'} />
          <Row k={s.people.length > 1 ? `Усі комплекти за день` : `Комплект за день`} v={formatUAH(price.perDayTotal)} />
          {price.discountPct > 0 && <Row k={`Знижка −${price.discountPct}%`} v={`−${formatUAH(price.discount)}`} accent />}
          <div className="flex items-baseline justify-between border-t border-ink/10 pt-3">
            <span className="font-bold">До сплати у прокаті</span>
            <span className="h-display text-2xl">{formatUAH(price.total)}</span>
          </div>
          <p className="text-[12px] text-ink-400">Онлайн-оплати немає — розрахунок під час видачі.</p>
        </div>
      </section>

      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-ink/10 bg-white p-4 text-[13.5px] leading-snug">
        <input type="checkbox" checked={s.consent} onChange={(e) => onChange({ consent: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#0B1F3A]" />
        <span>Розумію, що підбір — попередня рекомендація, а остаточний підбір, примірку та налаштування кріплень виконує співробітник прокату під час видачі.</span>
      </label>

      {error && <div role="alert" className="rounded-2xl bg-signal/10 p-4 text-sm font-medium text-signal">{error}</div>}
    </div>
  );
}

function Row({ k, v, accent = false }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-ink-500">{k}</span>
      <span className={`text-right font-semibold ${accent ? 'text-pine' : ''}`}>{v}</span>
    </div>
  );
}

export { Spinner };
