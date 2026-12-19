'use client';
import { addDays, daysWord, formatDateRange, todayISO, MAX_ADVANCE_DAYS, MAX_DAYS } from '@/lib/dates';
import { durationDiscountPct } from '@/lib/pricing';

/** Вибір дати початку та тривалості оренди (спільний для кроків «Підбір» і «Бронь»). */
export function PeriodPicker({
  start, days, onChange,
}: { start: string; days: number; onChange: (p: { start?: string; days?: number }) => void }) {
  const today = todayISO();
  const quick = [
    { label: 'Сьогодні', v: today },
    { label: 'Завтра', v: addDays(today, 1) },
    { label: 'Післязавтра', v: addDays(today, 2) },
  ];
  const end = addDays(start, days - 1);
  const disc = durationDiscountPct(days);
  return (
    <div className="card p-4 md:p-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <span className="label">Дата початку</span>
          <input
            type="date"
            className="input"
            value={start}
            min={today}
            max={addDays(today, MAX_ADVANCE_DAYS)}
            onChange={(e) => e.target.value && onChange({ start: e.target.value < today ? today : e.target.value })}
            aria-label="Дата початку оренди"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {quick.map((q) => (
              <button key={q.v} type="button" onClick={() => onChange({ start: q.v })}
                className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition ${start === q.v ? 'bg-ink text-white' : 'bg-frost-100 text-ink-700 hover:bg-frost-200'}`}>
                {q.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">Тривалість</span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Менше днів" onClick={() => onChange({ days: Math.max(1, days - 1) })} disabled={days <= 1}
              className="grid h-[50px] w-[50px] place-items-center rounded-xl border border-ink/15 bg-white text-xl font-semibold disabled:opacity-40">−</button>
            <div className="flex-1 rounded-xl bg-frost-50 py-2.5 text-center">
              <div className="text-lg font-bold leading-none" aria-live="polite">{daysWord(days)}</div>
              <div className="mt-1 text-[12px] text-ink-500">{disc ? `знижка −${disc}%` : 'від 3 днів — знижка'}</div>
            </div>
            <button type="button" aria-label="Більше днів" onClick={() => onChange({ days: Math.min(MAX_DAYS, days + 1) })} disabled={days >= MAX_DAYS}
              className="grid h-[50px] w-[50px] place-items-center rounded-xl border border-ink/15 bg-white text-xl font-semibold disabled:opacity-40">+</button>
          </div>
        </div>
      </div>
      <p className="mt-3 text-[13px] text-ink-500">
        Період оренди: <strong className="text-ink">{formatDateRange(start, end)}</strong>
      </p>
    </div>
  );
}
