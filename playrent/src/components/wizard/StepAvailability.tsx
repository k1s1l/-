'use client';
import { EquipIcon } from '@/components/art/EquipIcon';
import { Availability, SizeTile, bestAlternative } from './StepMatch';
import { CATEGORY_LABEL, SIZE_UNIT, formatUAH, type Category } from '@/lib/types';
import { formatDateRange, addDays } from '@/lib/dates';
import { personLabel, type Person, type Recs } from './state';
import { PersonAccordion } from './PersonAccordion';

export function StepAvailability({
  people, recsByPerson, loading, start, days, onPick, onBack, active, setActive,
}: {
  people: Person[]; recsByPerson: (Recs | null)[]; loading: boolean; start: string; days: number;
  onPick: (personIdx: number, c: Category, id: number) => void; onBack: () => void; active: number; setActive: (i: number) => void;
}) {
  const single = people.length === 1;
  const ready = recsByPerson.length === people.length && recsByPerson.every(Boolean);
  const bad = people.map((p, pi) =>
    (recsByPerson[pi] ?? []).filter((r) => {
      const c = r.candidates.find((x) => x.item.id === p.picks[r.category]);
      return !c || c.free <= 0;
    }).length,
  );
  const problems = bad.reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-6">
      <header>
        <h2 className="h-display text-2xl md:text-3xl">Перевірка наявності</h2>
        <p className="mt-2 text-ink-500">
          Актуальні залишки на <strong className="text-ink">{formatDateRange(start, addDays(start, days - 1))}</strong>.
          {single ? '' : ' Враховано, що кілька учасників можуть претендувати на одні й ті самі позиції.'} Одиниці резервуються за вами в момент підтвердження броні.
        </p>
      </header>

      {loading && !ready && <div className="skeleton h-40 rounded-3xl" />}

      <div className={`space-y-3 transition-opacity ${loading ? 'opacity-60' : ''}`}>
        {ready && people.map((p, pi) => {
          const recs = recsByPerson[pi]!;
          const rows = recs.map((r) => ({ r, c: r.candidates.find((x) => x.item.id === p.picks[r.category]) }));
          return (
            <PersonAccordion key={p.id} index={pi} single={single} open={single || active === pi || bad[pi] > 0 && active === -1} onToggle={() => setActive(active === pi ? -1 : pi)}
              title={personLabel(p, pi)} subtitle={bad[pi] ? `Потрібна увага: ${bad[pi]}` : 'Усе є в наявності'} status={bad[pi] ? 'warn' : 'ok'}>
              <div className="space-y-3">
                {rows.map(({ r, c }) => {
          if (!c)
            return (
              <div key={r.category} className="card flex items-center justify-between gap-3 p-4">
                <span className="font-semibold">{CATEGORY_LABEL[r.category]} — не обрано</span>
                <button className="btn btn-ice btn-sm" onClick={onBack}>Обрати</button>
              </div>
            );
          const out = c.free <= 0;
          const alt = out ? bestAlternative(r.candidates, c.item.id) : undefined;
          const pct = c.total ? Math.round((c.free / c.total) * 100) : 0;
          return (
            <div key={r.category} className={`card p-4 ${out ? 'ring-2 ring-signal/40' : ''}`}>
              <div className="flex items-center gap-4">
                <SizeTile c={c} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-500"><EquipIcon category={r.category} className="h-4 w-4" />{CATEGORY_LABEL[r.category]}</div>
                  <div className="font-bold leading-tight">{c.item.brand} {c.item.name}</div>
                  <div className="mt-1.5"><Availability free={c.free} total={c.total} /></div>
                </div>
                <div className="hidden text-right text-sm font-bold sm:block">{formatUAH(c.item.pricePerDay)}<div className="text-[12px] font-medium text-ink-400">за день</div></div>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-frost-100" aria-hidden>
                <div className={`h-full rounded-full transition-all duration-700 ${out ? 'bg-signal' : c.free <= 2 ? 'bg-amber-500' : 'bg-pine'}`} style={{ width: `${Math.max(out ? 0 : 6, pct)}%` }} />
              </div>
              <p className="mt-2 text-[12.5px] text-ink-500">
                Усього {c.item.sizeLabel ? `розміру ${c.item.sizeLabel}` : `${c.item.sizeValue} ${SIZE_UNIT[r.category]}`} у цій категорії: <strong className="text-ink">{c.sameSizeFree}</strong> доступно (усі моделі)
              </p>
              {out && (
                <div className="mt-3 rounded-2xl bg-signal/[.07] p-3 text-[13px]">
                  <p className="font-semibold text-signal">Немає в наявності на ці дати</p>
                  {alt ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-ink-700">Альтернатива: <strong>{alt.item.brand} {alt.item.name}</strong> — {alt.free} доступно</span>
                      <button className="btn btn-primary btn-sm" onClick={() => onPick(pi, r.category, alt.item.id)}>Замінити</button>
                    </div>
                  ) : <p className="mt-1 text-ink-600">Альтернатив немає. Змініть дати або позицію.</p>}
                </div>
              )}
            </div>
          );
        })}
              </div>
            </PersonAccordion>
          );
        })}
      </div>

      {problems > 0 && !loading && (
        <p role="alert" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          Щоб продовжити, потрібно вирішити позиції без наявності ({problems}). <button onClick={onBack} className="font-bold underline">Повернутись до підбору</button>
        </p>
      )}
    </div>
  );
}
