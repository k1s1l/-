'use client';
import { Field, TextInput } from '@/components/ui/Field';
import { LevelMark } from '@/components/art/Level';
import { LEVEL_HINT, LEVEL_LABEL, type Level } from '@/lib/types';
import { MAX_PEOPLE, PRESETS, personLabel, type GroupType, type Person, type WizardState } from './state';
import { PersonAccordion } from './PersonAccordion';

export function StepGroup({
  s, errors, active, setActive, onPreset, onPerson, onAdd, onRemove, onPhone,
}: {
  s: WizardState; errors: Record<string, string>; active: number; setActive: (i: number) => void;
  onPreset: (t: GroupType) => void; onPerson: (i: number, p: Partial<Person>) => void;
  onAdd: () => void; onRemove: (i: number) => void; onPhone: (v: string) => void;
}) {
  const single = s.people.length === 1;
  const personHasError = (i: number) => Object.keys(errors).some((k) => k.startsWith(`${i}.`));
  const complete = (p: Person) => !!(p.firstName && p.lastName && p.heightCm && p.weightKg && p.footEu && p.level);
  return (
    <div className="space-y-6">
      <header>
        <h2 className="h-display text-2xl md:text-3xl">Хто катається?</h2>
        <p className="mt-2 text-ink-500">Оберіть склад групи — для кожного учасника ми окремо підберемо розміри. Дата й час спільні для всієї групи.</p>
      </header>

      <div>
        <p className="label">Склад групи</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Склад групи">
          {PRESETS.map((p) => {
            const on = s.groupType === p.type;
            return (
              <button key={p.type} type="button" role="radio" aria-checked={on} onClick={() => onPreset(p.type)}
                className={`rounded-2xl border p-3.5 text-left transition ${on ? 'border-ink bg-ink text-white shadow-lift' : 'border-ink/12 bg-white hover:border-ink/40'}`}>
                <span className="block text-[14.5px] font-bold leading-tight">{p.label}</span>
                <span className={`mt-1 block text-[12px] ${on ? 'text-frost-200' : 'text-ink-500'}`}>{p.hint}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-frost-100 p-3">
          <span className="text-sm font-semibold text-ink-700">Кількість учасників</span>
          <span className="flex items-center gap-3">
            <button type="button" aria-label="Менше учасників" disabled={s.people.length <= 1} onClick={() => onRemove(s.people.length - 1)} className="grid h-10 w-10 place-items-center rounded-xl bg-white text-xl font-semibold disabled:opacity-40">−</button>
            <span className="h-display w-8 text-center text-xl" data-testid="people-count" aria-live="polite">{s.people.length}</span>
            <button type="button" aria-label="Більше учасників" disabled={s.people.length >= MAX_PEOPLE} onClick={onAdd} className="grid h-10 w-10 place-items-center rounded-xl bg-white text-xl font-semibold disabled:opacity-40">+</button>
          </span>
        </div>
      </div>

      <Field label="Контактний телефон" error={errors.phone} hint="Один номер на всю групу — для зв’язку щодо броні">
        <TextInput name="phone" type="tel" inputMode="tel" autoComplete="tel" value={s.phone} invalid={!!errors.phone} onChange={(e) => onPhone(e.target.value)} placeholder="+380 50 123 45 67" />
      </Field>

      <div className="space-y-3">
        {s.people.map((p, i) => (
          <PersonAccordion key={p.id} index={i} single={single} open={single || active === i}
            onToggle={() => setActive(active === i ? -1 : i)}
            title={personLabel(p, i)} subtitle={p.role && (p.firstName || p.lastName) ? p.role : complete(p) ? 'Дані заповнено' : 'Заповніть дані'}
            status={personHasError(i) ? 'warn' : complete(p) ? 'ok' : 'idle'}
            actions={!single ? <button type="button" onClick={() => onRemove(i)} aria-label={`Прибрати учасника ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-400 hover:bg-signal/10 hover:text-signal">×</button> : undefined}>
            <PersonFields i={i} p={p} errors={errors} onChange={(patch) => onPerson(i, patch)} showRole={!single} />
          </PersonAccordion>
        ))}
      </div>
      {!single && s.people.length < MAX_PEOPLE && (
        <button type="button" onClick={onAdd} className="btn btn-ghost w-full">+ Додати учасника</button>
      )}
    </div>
  );
}

function PersonFields({ i, p, errors, onChange, showRole }: { i: number; p: Person; errors: Record<string, string>; onChange: (p: Partial<Person>) => void; showRole: boolean }) {
  const e = (k: string) => errors[`${i}.${k}`];
  return (
    <div className="space-y-5">
      {showRole && (
        <Field label="Хто це (необов’язково)">
          <TextInput value={p.role} onChange={(ev) => onChange({ role: ev.target.value })} placeholder="Напр.: Мама, Друг" maxLength={30} />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Імʼя" error={e('firstName')}>
          <TextInput name={`firstName-${i}`} autoComplete={i === 0 ? 'given-name' : 'off'} value={p.firstName} invalid={!!e('firstName')} onChange={(ev) => onChange({ firstName: ev.target.value })} placeholder="Олена" />
        </Field>
        <Field label="Прізвище" error={e('lastName')}>
          <TextInput name={`lastName-${i}`} autoComplete={i === 0 ? 'family-name' : 'off'} value={p.lastName} invalid={!!e('lastName')} onChange={(ev) => onChange({ lastName: ev.target.value })} placeholder="Коваленко" />
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Зріст, см" error={e('heightCm')}>
          <TextInput name={`heightCm-${i}`} type="number" inputMode="numeric" min={90} max={220} value={p.heightCm} invalid={!!e('heightCm')} onChange={(ev) => onChange({ heightCm: ev.target.value })} placeholder="175" />
        </Field>
        <Field label="Вага, кг" error={e('weightKg')}>
          <TextInput name={`weightKg-${i}`} type="number" inputMode="numeric" min={15} max={180} value={p.weightKg} invalid={!!e('weightKg')} onChange={(ev) => onChange({ weightKg: ev.target.value })} placeholder="70" />
        </Field>
        <Field label="Нога, EU" error={e('footEu')}>
          <TextInput name={`footEu-${i}`} type="number" inputMode="decimal" step={0.5} min={25} max={52} value={p.footEu} invalid={!!e('footEu')} onChange={(ev) => onChange({ footEu: ev.target.value })} placeholder="42" />
        </Field>
      </div>
      <fieldset>
        <legend className="label">Рівень катання</legend>
        <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup">
          {([1, 2, 3] as Level[]).map((l) => {
            const on = p.level === l;
            return (
              <button key={l} type="button" role="radio" aria-checked={on} onClick={() => onChange({ level: l })}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition sm:flex-col sm:items-start sm:gap-2 ${on ? 'border-ink bg-ink text-white shadow-lift' : 'border-ink/12 bg-white hover:border-ink/40'}`}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${on ? 'bg-white' : 'bg-frost-50'}`}><LevelMark level={l} className="h-5 w-5" /></span>
                <span>
                  <span className="block font-bold">{LEVEL_LABEL[l]}</span>
                  <span className={`mt-0.5 block text-[13px] leading-snug ${on ? 'text-frost-200' : 'text-ink-500'}`}>{LEVEL_HINT[l]}</span>
                </span>
              </button>
            );
          })}
        </div>
        {e('level') && <p className="err" role="alert">{e('level')}</p>}
      </fieldset>
    </div>
  );
}
