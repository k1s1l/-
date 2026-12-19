'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api-client';
import { calcPrice } from '@/lib/pricing';
import { addDays, todayISO } from '@/lib/dates';
import { customerSchema, zodMessage } from '@/lib/validation';
import { formatUAH, type Category } from '@/lib/types';
import { Spinner } from '@/components/ui/Field';
import { Stepper } from './Stepper';
import { StepCustomer } from './StepCustomer';
import { StepGear, selectedCategories } from './StepGear';
import { StepMatch } from './StepMatch';
import { StepAvailability } from './StepAvailability';
import { StepBooking } from './StepBooking';
import { Success } from './Success';
import { emptyCustomer, type Created, type Recs, type WizardState } from './state';

const KEY = 'playrent-wizard-v1';

const initial = (): WizardState => ({
  step: 0,
  customer: emptyCustomer,
  mode: 'kit',
  kitType: 'ski',
  addons: [],
  customCats: [],
  start: addDays(todayISO(), 1),
  days: 1,
  pickupTime: '',
  picks: {},
  consent: false,
});

export function BookingWizard() {
  const [s, setS] = useState<WizardState>(initial);
  const [hydrated, setHydrated] = useState(false);
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [gearError, setGearError] = useState('');
  const [recs, setRecs] = useState<Recs | null>(null);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(false);
  const [recError, setRecError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [created, setCreated] = useState<Created | null>(null);
  const [slotRefresh, setSlotRefresh] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

  const patch = useCallback((p: Partial<WizardState>) => setS((prev) => ({ ...prev, ...p })), []);

  // --- Відновлення/збереження прогресу (sessionStorage) ---
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as WizardState;
        const base = initial();
        // Минула дата → скидаємо на «завтра»
        const start = saved.start >= todayISO() ? saved.start : base.start;
        setS({ ...base, ...saved, start, consent: false, pickupTime: saved.start >= todayISO() ? saved.pickupTime : '' });
      }
    } catch {}
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (hydrated && !created) sessionStorage.setItem(KEY, JSON.stringify(s));
  }, [s, hydrated, created]);

  const cats = useMemo(() => selectedCategories(s), [s.mode, s.kitType, s.addons, s.customCats]); // eslint-disable-line react-hooks/exhaustive-deps
  const catsKey = cats.join(',');
  const cu = s.customer;

  // --- Завантаження підбору та наявності ---
  const fetchRecs = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setRecError('');
      const r = await api<{ recommendations: Recs; disclaimer: string }>('/api/recommend', {
        body: {
          customer: { heightCm: cu.heightCm, weightKg: cu.weightKg, footEu: cu.footEu, level: cu.level },
          categories: catsKey.split(',').filter(Boolean),
          start: s.start,
          days: s.days,
        },
        signal,
      });
      if (signal?.aborted) return;
      setLoading(false);
      if (!r.ok) {
        if (r.error.code !== 'aborted') setRecError(r.error.message);
        return;
      }
      setRecs(r.data.recommendations);
      setDisclaimer(r.data.disclaimer);
      // Автоматичний вибір найкращої доступної позиції для категорій без вибору
      setS((prev) => {
        const picks: Partial<Record<Category, number>> = {};
        for (const rec of r.data.recommendations) {
          const cur = prev.picks[rec.category];
          if (cur && rec.candidates.some((c) => c.item.id === cur)) picks[rec.category] = cur;
          else {
            const best = rec.candidates.find((c) => c.free > 0 && c.fit.grade !== 'poor') ?? rec.candidates.find((c) => c.free > 0);
            if (best) picks[rec.category] = best.item.id;
          }
        }
        return { ...prev, picks };
      });
    },
    [cu.heightCm, cu.weightKg, cu.footEu, cu.level, catsKey, s.start, s.days],
  );

  useEffect(() => {
    if (!hydrated || s.step < 2 || s.step > 4 || !catsKey || created) return;
    const ac = new AbortController();
    const t = setTimeout(() => fetchRecs(ac.signal), 200);
    return () => { clearTimeout(t); ac.abort(); };
  }, [hydrated, s.step, fetchRecs, catsKey, created]);

  const goto = (n: number, d?: 'fwd' | 'back') => {
    setDir(d ?? (n >= s.step ? 'fwd' : 'back'));
    patch({ step: n });
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  // --- Валідація кроків ---
  const validateCustomer = () => {
    const p = customerSchema.safeParse({ ...cu, level: cu.level || undefined });
    if (p.success) { setErrors({}); return true; }
    const m = zodMessage(p.error).fields;
    if (m.level) m.level = 'Оберіть рівень катання';
    setErrors(m);
    return false;
  };

  const chosen = (recs ?? []).flatMap((r) => {
    const c = r.candidates.find((x) => x.item.id === s.picks[r.category]);
    return c ? [c] : [];
  });
  const allPicked = !!recs && recs.length === cats.length && recs.every((r) => !!r.candidates.find((x) => x.item.id === s.picks[r.category]));
  const allInStock = allPicked && chosen.every((c) => c.free > 0);
  const price = calcPrice(chosen.map((c) => c.item.pricePerDay), s.days);

  const submit = async () => {
    setSubmitError('');
    setSubmitting(true);
    const r = await api<Created>('/api/bookings', {
      body: {
        customer: { ...cu, heightCm: Number(cu.heightCm), weightKg: Number(cu.weightKg), footEu: Number(cu.footEu) },
        rental: { startDate: s.start, days: s.days, pickupTime: s.pickupTime },
        itemIds: chosen.map((c) => c.item.id),
      },
    });
    setSubmitting(false);
    if (r.ok) {
      sessionStorage.removeItem(KEY);
      setCreated(r.data);
      setDir('fwd');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const e = r.error;
    setSubmitError(e.message);
    if (e.code === 'unavailable') { await fetchRecs(); goto(3, 'back'); }
    else if (e.code === 'slot_full') { patch({ pickupTime: '' }); setSlotRefresh((n) => n + 1); }
    else if (e.code === 'validation' && e.details) {
      const f: Record<string, string> = {};
      for (const [k, v] of Object.entries(e.details as Record<string, string>)) f[k.replace(/^customer\./, '')] = v;
      setErrors(f);
      if (Object.keys(f).some((k) => ['firstName', 'lastName', 'phone', 'heightCm', 'weightKg', 'footEu', 'level'].includes(k))) goto(0, 'back');
    }
  };

  const next = () => {
    if (s.step === 0) { if (validateCustomer()) goto(1); }
    else if (s.step === 1) {
      if (!cats.length) { setGearError('Оберіть хоча б одну позицію'); return; }
      setGearError(''); setRecs(null); goto(2);
    }
    else if (s.step === 2) { if (allPicked && !loading) goto(3); }
    else if (s.step === 3) { if (allInStock && !loading) goto(4); }
    else if (s.step === 4) { if (s.pickupTime && s.consent && !submitting) submit(); }
  };

  const nextDisabled =
    (s.step === 1 && cats.length === 0) ||
    (s.step === 2 && (!allPicked || loading)) ||
    (s.step === 3 && (!allInStock || loading)) ||
    (s.step === 4 && (!s.pickupTime || !s.consent || submitting || !allInStock));

  const nextLabel = ['Далі: спорядження', 'Підібрати комплект', 'Перевірити наявність', 'Обрати дату й час', 'Підтвердити бронювання'][s.step];

  const reset = () => {
    sessionStorage.removeItem(KEY);
    setCreated(null); setRecs(null); setS(initial()); setErrors({}); setSubmitError('');
  };

  if (!hydrated)
    return <div className="mx-auto max-w-2xl px-5 py-16"><div className="skeleton h-96 rounded-3xl" /></div>;

  if (created)
    return <div className="mx-auto max-w-2xl px-5 py-10"><Success created={created} onNew={reset} /></div>;

  return (
    <div ref={topRef} className="scroll-mt-20">
      <div className="pb-4 pt-6 sm:pb-12"><Stepper step={s.step} onJump={(i) => goto(i, 'back')} /></div>

      <div className="mx-auto max-w-2xl px-5 pb-40 pt-4">
        <div key={s.step} className={dir === 'fwd' ? 'animate-step-fwd' : 'animate-step-back'}>
          {s.step === 0 && <StepCustomer value={cu} errors={errors} onChange={(p) => { patch({ customer: { ...cu, ...p } }); setErrors({}); }} />}
          {s.step === 1 && (
            <>
              <StepGear s={s} onChange={(p) => { patch(p); setGearError(''); }} />
              {gearError && <p role="alert" className="err mt-3">{gearError}</p>}
            </>
          )}
          {s.step === 2 && (
            <StepMatch
              recs={recs} loading={loading} error={recError} picks={s.picks} disclaimer={disclaimer}
              onPick={(c, id) => patch({ picks: { ...s.picks, [c]: id } })}
              start={s.start} days={s.days} onPeriod={(p) => patch({ ...p, pickupTime: p.start ? '' : s.pickupTime })}
              canRemove={s.mode === 'custom' ? cats.length > 1 : false}
              onRemove={(c) => patch({ customCats: s.customCats.filter((x) => x !== c), picks: { ...s.picks, [c]: undefined } })}
            />
          )}
          {s.step === 3 && (
            <StepAvailability recs={recs} loading={loading} picks={s.picks} start={s.start} days={s.days}
              onPick={(c, id) => patch({ picks: { ...s.picks, [c]: id } })} onBack={() => goto(2, 'back')} />
          )}
          {s.step === 4 && <StepBooking s={s} recs={recs} onChange={patch} error={submitError} slotRefresh={slotRefresh} />}
        </div>
      </div>

      {/* Нижня панель дій — закріплена, зручна для великого пальця */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/[.08] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-5 pb-safe pt-3">
          {s.step > 0 && (
            <button className="btn btn-ghost !px-4" onClick={() => goto(s.step - 1, 'back')} aria-label="Назад">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
          )}
          <div className="hidden min-w-[86px] sm:block">
            {s.step >= 2 && chosen.length > 0 && (<><div className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Разом</div><div className="font-bold">{formatUAH(price.total)}</div></>)}
          </div>
          <button className="btn btn-primary flex-1" onClick={next} disabled={nextDisabled} data-testid="next">
            {submitting ? <Spinner /> : null}
            <span>{nextLabel}</span>
            {s.step >= 2 && chosen.length > 0 && <span className="rounded-lg bg-white/15 px-2 py-0.5 text-[13px] sm:hidden">{formatUAH(price.total)}</span>}
          </button>
        </div>
      </div>
    </div>
  );
}
