'use client';
import { EquipIcon } from '@/components/art/EquipIcon';
import { LevelMark } from '@/components/art/Level';
import { GRADE_LABEL, type Grade } from '@/lib/matching';
import { CATEGORY_LABEL, SIZE_UNIT, formatUAH, type Category, type Level } from '@/lib/types';
import type { Candidate } from '@/lib/recommend';
import { personLabel, type Person, type Recs } from './state';
import { PersonAccordion } from './PersonAccordion';
import { PeriodPicker } from './PeriodPicker';

export const GRADE_STYLE: Record<Grade, string> = {
  best: 'bg-pine/10 text-pine',
  good: 'bg-frost-100 text-ink-700',
  possible: 'bg-amber-100 text-amber-800',
  poor: 'bg-signal/10 text-signal',
};

export function SizeTile({ c, className = '' }: { c: Candidate; className?: string }) {
  const { item } = c;
  const big = item.sizeLabel ?? (item.sizeValue != null ? String(item.sizeValue).replace('.', ',') : '—');
  const unit = item.sizeLabel ? '' : SIZE_UNIT[item.category];
  return (
    <div className={`flex h-[72px] w-[72px] shrink-0 flex-col items-center justify-center rounded-2xl bg-frost-100 text-ink ${className}`}>
      <span className="h-display text-[22px] leading-none">{big}</span>
      <span className="mt-1 text-[11px] font-bold uppercase tracking-wider text-ink-500">{unit || 'розмір'}</span>
    </div>
  );
}

export function Availability({ free, total, compact = false }: { free: number; total: number; compact?: boolean }) {
  if (free <= 0)
    return <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-signal"><span className="h-2 w-2 rounded-full bg-signal" />Немає в наявності</span>;
  const low = free <= 2;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-bold ${low ? 'text-amber-700' : 'text-pine'}`}>
      <span className={`h-2 w-2 rounded-full ${low ? 'bg-amber-500' : 'bg-pine'}`} />
      {free} доступно{!compact && low ? ' · мало' : ''}
      {!compact && <span className="font-medium text-ink-400">з {total}</span>}
    </span>
  );
}

export function bestAlternative(cands: Candidate[], excludeId: number): Candidate | undefined {
  return cands.find((c) => c.item.id !== excludeId && c.free > 0 && c.fit.grade !== 'poor');
}

function PersonRecs({
  recs, picks, onPick, onRemove, canRemove,
}: {
  recs: Recs; picks: Partial<Record<Category, number>>; onPick: (c: Category, id: number) => void;
  onRemove: (c: Category) => void; canRemove: boolean;
}) {
  return (
    <div className="space-y-9">
      {recs.map((r) => (
          <section key={r.category} aria-labelledby={`cat-${r.category}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-white"><EquipIcon category={r.category} className="h-6 w-6" /></span>
                <div>
                  <h3 id={`cat-${r.category}`} className="font-bold leading-tight">{CATEGORY_LABEL[r.category]}</h3>
                  <p className="text-[13px] text-ink-500">Для вас: <strong className="text-ink">{r.target.text}</strong></p>
                </div>
              </div>
              {canRemove && <button type="button" onClick={() => onRemove(r.category)} className="text-[13px] font-semibold text-ink-400 hover:text-signal">Прибрати</button>}
            </div>
            {r.noFit && (
              <p className="mb-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">
                Для ваших параметрів у цій категорії немає ідеально підходящих позицій. Показано найближчі варіанти — співробітник допоможе з підбором на місці.
              </p>
            )}
            {r.candidates.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-ink-500 card">У цій категорії поки немає позицій.</p>}
            <div className="space-y-3">
              {r.candidates.map((c) => {
                const selected = picks[r.category] === c.item.id;
                const out = c.free <= 0;
                const alt = out ? bestAlternative(r.candidates, c.item.id) : undefined;
                return (
                  <div key={c.item.id}
                    className={`relative rounded-3xl border bg-white p-4 transition ${selected ? 'border-ink shadow-lift ring-2 ring-ink' : 'border-ink/[.08] shadow-card'} ${out ? 'bg-ink/[.02]' : ''}`}>
                    <button type="button" disabled={out} aria-pressed={selected} onClick={() => onPick(r.category, c.item.id)}
                      className="flex w-full items-start gap-4 text-left disabled:cursor-not-allowed">
                      <SizeTile c={c} className={out ? 'opacity-50' : ''} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className={`font-bold leading-tight ${out ? 'text-ink-400' : ''}`}>{c.item.brand} {c.item.name}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-500">
                              <span className="flex items-center gap-1">
                                {([1, 2, 3] as Level[]).filter((l) => l >= c.item.levelMin && l <= c.item.levelMax).map((l) => <LevelMark key={l} level={l} className="h-3 w-3" />)}
                              </span>
                              {c.item.flex != null && <span>жорсткість {c.item.flex}</span>}
                              {c.item.weightMin != null && <span>{c.item.weightMin}–{c.item.weightMax} кг</span>}
                            </div>
                          </div>
                          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition ${selected ? 'border-ink bg-ink text-white' : 'border-ink/20'}`}>
                            {selected && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <span className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${GRADE_STYLE[c.fit.grade]}`}>{GRADE_LABEL[c.fit.grade]}</span>
                          <Availability free={c.free} total={c.total} />
                          <span className="ml-auto text-sm font-bold">{formatUAH(c.item.pricePerDay)}<span className="font-medium text-ink-400"> / день</span></span>
                        </div>
                      </div>
                    </button>
                    {(c.fit.warnings.length > 0 || c.fit.reasons.length > 0) && !out && (
                      <ul className="mt-3 space-y-1 border-t border-ink/[.06] pt-3 text-[12.5px] leading-snug">
                        {c.fit.reasons.slice(0, 2).map((t) => <li key={t} className="flex gap-2 text-ink-600"><span className="text-pine">✓</span>{t}</li>)}
                        {c.fit.warnings.map((t) => <li key={t} className="flex gap-2 text-amber-800"><span>!</span>{t}</li>)}
                      </ul>
                    )}
                    {out && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink/[.06] pt-3 text-[13px]">
                        {alt ? (
                          <>
                            <span className="text-ink-600">Альтернатива: <strong>{alt.item.brand} {alt.item.name}</strong> ({alt.item.sizeLabel ?? alt.item.sizeValue}{alt.item.sizeLabel ? '' : ' ' + SIZE_UNIT[alt.item.category]}) — {alt.free} доступно</span>
                            <button type="button" className="btn btn-ice btn-sm" onClick={() => onPick(r.category, alt.item.id)}>Обрати її</button>
                          </>
                        ) : <span className="text-ink-500">Альтернативи на ці дати немає. Спробуйте інші дати.</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
    </div>
  );
}

export function StepMatch({
  people, recsByPerson, loading, error, onPick, start, days, onPeriod, disclaimer, onRemove, active, setActive,
}: {
  people: Person[]; recsByPerson: (Recs | null)[]; loading: boolean; error: string;
  onPick: (personIdx: number, c: Category, id: number) => void; start: string; days: number;
  onPeriod: (p: { start?: string; days?: number }) => void; disclaimer: string;
  onRemove: (personIdx: number, c: Category) => void; active: number; setActive: (i: number) => void;
}) {
  const single = people.length === 1;
  const ready = recsByPerson.length === people.length && recsByPerson.every(Boolean);
  return (
    <div className="space-y-6">
      <header>
        <h2 className="h-display text-2xl md:text-3xl">Підбір спорядження</h2>
        <p className="mt-2 text-ink-500">
          Ми зважили зріст, вагу, розмір ноги та рівень {single ? 'катання' : 'кожного учасника'} й перевірили склад на ваші дати.
        </p>
      </header>
      <PeriodPicker start={start} days={days} onChange={onPeriod} />

      <div className="flex gap-3 rounded-2xl bg-frost-100 p-4 text-[13.5px] leading-relaxed text-ink-700">
        <svg className="mt-0.5 h-5 w-5 shrink-0 text-ink-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v5h1" /></svg>
        <p>{disclaimer || 'Підбір — попередня рекомендація. Остаточний підбір підтверджує співробітник прокату.'}</p>
      </div>

      {error && <div role="alert" className="rounded-2xl bg-signal/10 p-4 text-sm font-medium text-signal">{error}</div>}
      {loading && !ready && <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-28 rounded-3xl" />)}</div>}

      <div className={`space-y-3 transition-opacity ${loading && ready ? 'opacity-50' : ''}`}>
        {ready && people.map((p, pi) => {
          const recs = recsByPerson[pi]!;
          const ok = recs.every((r) => r.candidates.some((c) => c.item.id === p.picks[r.category] && c.free > 0));
          return (
            <PersonAccordion key={p.id} index={pi} single={single} open={single || active === pi} onToggle={() => setActive(active === pi ? -1 : pi)}
              title={personLabel(p, pi)} subtitle={`${p.heightCm} см · ${p.weightKg} кг · ${p.footEu} EU`} status={ok ? 'ok' : 'warn'}>
              <PersonRecs recs={recs} picks={p.picks} onPick={(c, id) => onPick(pi, c, id)} onRemove={(c) => onRemove(pi, c)} canRemove={p.mode === 'custom' && recs.length > 1} />
            </PersonAccordion>
          );
        })}
      </div>
    </div>
  );
}
