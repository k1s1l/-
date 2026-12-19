'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api-client';
import { calcPrice } from '@/lib/pricing';
import { addDays, todayISO } from '@/lib/dates';
import { normalizePhone, personSchema, zodMessage } from '@/lib/validation';
import { formatUAH, type Category } from '@/lib/types';
import type { Candidate } from '@/lib/recommend';
import { Spinner } from '@/components/ui/Field';
import { Stepper } from './Stepper';
import { StepGroup } from './StepGroup';
import { StepGearGroup, selectedCategories } from './StepGear';
import { StepMatch } from './StepMatch';
import { StepAvailability } from './StepAvailability';
import { StepBooking } from './StepBooking';
import { Success } from './Success';
import { MAX_PEOPLE, PRESETS, newPerson, type Created, type GroupType, type Person, type Recs, type WizardState } from './state';

const KEY = 'playrent-wizard-v2';

const initial = (): WizardState => ({
  step: 0,
  phone: '',
  groupType: 'solo',
  people: [{ ...newPerson('Я'), id: 'p0' }],
  start: addDays(todayISO(), 1),
  days: 1,
  pickupTime: '',
  consent: false,
});

export function BookingWizard() {
  const [s, setS] = useState<WizardState>(initial);
  const [hydrated, setHydrated] = useState(false);
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [gearError, setGearError] = useState('');
  const [rawRecs, setRawRecs] = useState<(Recs | null)[]>([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(false);
  const [recError, setRecError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [created, setCreated] = useState<Created | null>(null);
  const [slotRefresh, setSlotRefresh] = useState(0);
  const [active, setActive] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

  const patch = useCallback((p: Partial<WizardState>) => setS((prev) => ({ ...prev, ...p })), []);
  const patchPerson = useCallback(
    (i: number, p: Partial<Person>) => setS((prev) => ({ ...prev, people: prev.people.map((x, k) => (k === i ? { ...x, ...p } : x)) })),
    [],
  );

  // --- Відновлення/збереження прогресу (sessionStorage) ---
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as WizardState;
        const base = initial();
        const fresh = saved.start >= todayISO();
        setS({ ...base, ...saved, start: fresh ? saved.start : base.start, consent: false, pickupTime: fresh ? saved.pickupTime : '' });
      }
    } catch {}
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (hydrated && !created) sessionStorage.setItem(KEY, JSON.stringify(s));
  }, [s, hydrated, created]);

  // Ключ параметрів, від яких залежить підбір
  const fetchKey = JSON.stringify([
    s.people.map((p) => [p.heightCm, p.weightKg, p.footEu, p.level, selectedCategories(p).join(',')]),
    s.start,
    s.days,
  ]);

  // --- Завантаження підбору та наявності для всієї групи ---
  const fetchRecs = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setRecError('');
      const r = await api<{ results: Recs[]; disclaimer: string }>('/api/recommend', {
        body: {
          people: s.people.map((p) => ({
            customer: { heightCm: p.heightCm, weightKg: p.weightKg, footEu: p.footEu, level: p.level },
            categories: selectedCategories(p),
          })),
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
      setRawRecs(r.data.results);
      setDisclaimer(r.data.disclaimer);
      // Авто-вибір: послідовно по учасниках, з урахуванням того, що одиниць може бути менше, ніж людей
      setS((prev) => {
        const used = new Map<number, number>();
        const people = prev.people.map((p, pi) => {
          const picks: Partial<Record<Category, number>> = {};
          for (const rec of r.data.results[pi] ?? []) {
            const left = (c: Candidate) => c.free - (used.get(c.item.id) ?? 0);
            const cur = p.picks[rec.category];
            let choice = rec.candidates.find((c) => c.item.id === cur && left(c) > 0);
            if (!choice) choice = rec.candidates.find((c) => left(c) > 0 && c.fit.grade !== 'poor') ?? rec.candidates.find((c) => left(c) > 0);
            if (!choice && cur) choice = rec.candidates.find((c) => c.item.id === cur);
            if (choice) {
              picks[rec.category] = choice.item.id;
              used.set(choice.item.id, (used.get(choice.item.id) ?? 0) + 1);
            }
          }
          return { ...p, picks };
        });
        return { ...prev, people };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fetchKey],
  );

  useEffect(() => {
    if (!hydrated || s.step < 2 || s.step > 4 || created) return;
    if (s.people.some((p) => selectedCategories(p).length === 0)) return;
    const ac = new AbortController();
    const t = setTimeout(() => fetchRecs(ac.signal), 200);
    return () => { clearTimeout(t); ac.abort(); };
  }, [hydrated, s.step, fetchRecs, created]); // eslint-disable-line react-hooks/exhaustive-deps

  // Скоригована наявність: віднімаємо позиції, які вже обрали ІНШІ учасники групи
  const recsByPerson: (Recs | null)[] = useMemo(() => {
    if (rawRecs.length !== s.people.length) return s.people.map(() => null);
    return s.people.map((_, pi) => {
      const recs = rawRecs[pi];
      if (!recs) return null;
      return recs.map((rec) => ({
        ...rec,
        candidates: rec.candidates.map((c) => {
          let others = 0;
          s.people.forEach((q, qi) => {
            if (qi === pi) return;
            for (const id of Object.values(q.picks)) if (id === c.item.id) others++;
          });
          return { ...c, free: Math.max(0, c.free - others) };
        }),
      }));
    });
  }, [rawRecs, s.people]);

  const goto = (n: number, d?: 'fwd' | 'back') => {
    setDir(d ?? (n >= s.step ? 'fwd' : 'back'));
    setActive(0);
    patch({ step: n });
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  // --- Дії з групою ---
  const applyPreset = (t: GroupType) => {
    const pr = PRESETS.find((p) => p.type === t)!;
    setS((prev) => {
      const people = pr.roles.map((role, i) => {
        const old = prev.people[i];
        return old ? { ...old, role } : newPerson(role);
      });
      // «Сім’я» тощо — спільне прізвище
      if (pr.sharedSurname && people[0].lastName) for (const p of people) if (!p.lastName) p.lastName = people[0].lastName;
      // Для «компанії» залишаємо вже наявних людей, якщо їх більше пресету
      const extra = t === 'friends' ? prev.people.slice(people.length) : [];
      return { ...prev, groupType: t, people: [...people, ...extra] };
    });
    setActive(0);
    setErrors({});
  };
  const addPerson = () => {
    setS((prev) => {
      if (prev.people.length >= MAX_PEOPLE) return prev;
      const n = prev.people.length + 1;
      const pr = PRESETS.find((p) => p.type === prev.groupType)!;
      const np = newPerson(pr.sharedSurname ? '' : `Друг ${n}`);
      if (pr.sharedSurname) np.lastName = prev.people[0]?.lastName ?? '';
      return { ...prev, people: [...prev.people, np] };
    });
    setActive(s.people.length);
  };
  const removePerson = (i: number) => {
    setS((prev) => (prev.people.length <= 1 ? prev : { ...prev, people: prev.people.filter((_, k) => k !== i) }));
    setActive(-1);
    setErrors({});
  };
  const onPerson = (i: number, p: Partial<Person>) => {
    setS((prev) => {
      const pr = PRESETS.find((x) => x.type === prev.groupType)!;
      let people = prev.people.map((x, k) => (k === i ? { ...x, ...p } : x));
      // Спільне прізвище для родини: поки прізвище інших порожнє або збігалось зі старим значенням першого
      if (i === 0 && p.lastName !== undefined && pr.sharedSurname) {
        const old = prev.people[0].lastName;
        people = people.map((x, k) => (k > 0 && (x.lastName === '' || x.lastName === old) ? { ...x, lastName: p.lastName! } : x));
      }
      return { ...prev, people };
    });
    setErrors({});
  };
  const applyGearToAll = (i: number) =>
    setS((prev) => {
      const src = prev.people[i];
      return { ...prev, people: prev.people.map((x) => ({ ...x, mode: src.mode, kitType: src.kitType, addons: src.addons, customCats: src.customCats, picks: {} })) };
    });

  // --- Валідація кроків ---
  const validatePeople = () => {
    const errs: Record<string, string> = {};
    if (!normalizePhone(s.phone)) errs.phone = 'Невірний номер. Формат: +380 XX XXX XX XX';
    s.people.forEach((p, i) => {
      const r = personSchema.safeParse({ ...p, level: p.level || undefined });
      if (!r.success) for (const [k, v] of Object.entries(zodMessage(r.error).fields)) errs[`${i}.${k}`] = k === 'level' ? 'Оберіть рівень катання' : v;
    });
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = s.people.findIndex((_, i) => Object.keys(errs).some((k) => k.startsWith(`${i}.`)));
      if (first >= 0) setActive(first);
      return false;
    }
    return true;
  };

  const chosenAll = s.people.flatMap((p, pi) =>
    (recsByPerson[pi] ?? []).flatMap((r) => {
      const c = r.candidates.find((x) => x.item.id === p.picks[r.category]);
      return c ? [c] : [];
    }),
  );
  const allPicked =
    recsByPerson.every(Boolean) &&
    s.people.every((p, pi) => (recsByPerson[pi] ?? []).length === selectedCategories(p).length && (recsByPerson[pi] ?? []).every((r) => r.candidates.some((x) => x.item.id === p.picks[r.category])));
  const allInStock = allPicked && chosenAll.every((c) => c.free > 0);
  const price = calcPrice(chosenAll.map((c) => c.item.pricePerDay), s.days);

  const submit = async () => {
    setSubmitError('');
    setSubmitting(true);
    const r = await api<Created>('/api/bookings', {
      body: {
        phone: s.phone,
        groupType: s.groupType,
        people: s.people.map((p) => ({
          role: p.role, firstName: p.firstName, lastName: p.lastName,
          heightCm: Number(p.heightCm), weightKg: Number(p.weightKg), footEu: Number(p.footEu), level: p.level,
          itemIds: selectedCategories(p).flatMap((c) => (p.picks[c] ? [p.picks[c]!] : [])),
        })),
        rental: { startDate: s.start, days: s.days, pickupTime: s.pickupTime },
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
      for (const [k, v] of Object.entries(e.details as Record<string, string>)) f[k.replace(/^people\./, '')] = v;
      setErrors(f);
      goto(0, 'back');
    }
  };

  const next = () => {
    if (s.step === 0) { if (validatePeople()) goto(1); }
    else if (s.step === 1) {
      const bad = s.people.findIndex((p) => selectedCategories(p).length === 0);
      if (bad >= 0) { setGearError(`Оберіть спорядження для учасника ${bad + 1}`); setActive(bad); return; }
      setGearError(''); setRawRecs([]); goto(2);
    }
    else if (s.step === 2) { if (allPicked && !loading) goto(3); }
    else if (s.step === 3) { if (allInStock && !loading) goto(4); }
    else if (s.step === 4) { if (s.pickupTime && s.consent && !submitting) submit(); }
  };

  const nextDisabled =
    (s.step === 2 && (!allPicked || loading)) ||
    (s.step === 3 && (!allInStock || loading)) ||
    (s.step === 4 && (!s.pickupTime || !s.consent || submitting || !allInStock));

  const nextLabel = ['Далі: спорядження', 'Підібрати комплекти', 'Перевірити наявність', 'Обрати дату й час', 'Підтвердити бронювання'][s.step];

  const reset = () => {
    sessionStorage.removeItem(KEY);
    setCreated(null); setRawRecs([]); setS(initial()); setErrors({}); setSubmitError(''); setActive(0);
  };

  if (!hydrated) return <div className="mx-auto max-w-2xl px-5 py-16"><div className="skeleton h-96 rounded-3xl" /></div>;
  if (created) return <div className="mx-auto max-w-2xl px-5 py-10"><Success created={created} onNew={reset} /></div>;

  const pick = (pi: number, c: Category, id: number) =>
    setS((prev) => ({ ...prev, people: prev.people.map((x, k) => (k === pi ? { ...x, picks: { ...x.picks, [c]: id } } : x)) }));
  const removeCat = (pi: number, c: Category) =>
    setS((prev) => ({ ...prev, people: prev.people.map((x, k) => (k === pi ? { ...x, customCats: x.customCats.filter((y) => y !== c), picks: { ...x.picks, [c]: undefined } } : x)) }));

  return (
    <div ref={topRef} className="scroll-mt-20">
      <div className="pb-4 pt-6 sm:pb-12"><Stepper step={s.step} onJump={(i) => goto(i, 'back')} /></div>

      <div className="mx-auto max-w-2xl px-5 pb-40 pt-4">
        <div key={s.step} className={dir === 'fwd' ? 'animate-step-fwd' : 'animate-step-back'}>
          {s.step === 0 && (
            <StepGroup s={s} errors={errors} active={active} setActive={setActive} onPreset={applyPreset} onPerson={onPerson}
              onAdd={addPerson} onRemove={removePerson} onPhone={(v) => { patch({ phone: v }); setErrors({}); }} />
          )}
          {s.step === 1 && (
            <>
              <StepGearGroup s={s} active={active} setActive={setActive} onPerson={(i, p) => { patchPerson(i, p); setGearError(''); }} onApplyAll={applyGearToAll} />
              {gearError && <p role="alert" className="err mt-3">{gearError}</p>}
            </>
          )}
          {s.step === 2 && (
            <StepMatch people={s.people} recsByPerson={recsByPerson} loading={loading} error={recError} disclaimer={disclaimer}
              onPick={pick} start={s.start} days={s.days} onPeriod={(p) => patch({ ...p, pickupTime: p.start ? '' : s.pickupTime })}
              onRemove={removeCat} active={active} setActive={setActive} />
          )}
          {s.step === 3 && (
            <StepAvailability people={s.people} recsByPerson={recsByPerson} loading={loading} start={s.start} days={s.days}
              onPick={pick} onBack={() => goto(2, 'back')} active={active} setActive={setActive} />
          )}
          {s.step === 4 && <StepBooking s={s} recsByPerson={recsByPerson} onChange={patch} error={submitError} slotRefresh={slotRefresh} />}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/[.08] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-5 pb-safe pt-3">
          {s.step > 0 && (
            <button className="btn btn-ghost !px-4" onClick={() => goto(s.step - 1, 'back')} aria-label="Назад">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
          )}
          <div className="hidden min-w-[86px] sm:block">
            {s.step >= 2 && chosenAll.length > 0 && (<><div className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Разом · {s.people.length} {s.people.length === 1 ? 'особа' : 'осіб'}</div><div className="font-bold">{formatUAH(price.total)}</div></>)}
          </div>
          <button className="btn btn-primary flex-1" onClick={next} disabled={nextDisabled} data-testid="next">
            {submitting ? <Spinner /> : null}
            <span>{nextLabel}</span>
            {s.step >= 2 && chosenAll.length > 0 && <span className="rounded-lg bg-white/15 px-2 py-0.5 text-[13px] sm:hidden">{formatUAH(price.total)}</span>}
          </button>
        </div>
      </div>
    </div>
  );
}
