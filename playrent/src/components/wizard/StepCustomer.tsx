'use client';
import { Field, TextInput } from '@/components/ui/Field';
import { LevelMark } from '@/components/art/Level';
import { LEVEL_HINT, LEVEL_LABEL, type Level } from '@/lib/types';
import type { CustomerForm } from './state';

export function StepCustomer({
  value, errors, onChange,
}: { value: CustomerForm; errors: Record<string, string>; onChange: (p: Partial<CustomerForm>) => void }) {
  const e = (k: string) => errors[k];
  return (
    <div className="space-y-6">
      <header>
        <h2 className="h-display text-2xl md:text-3xl">Розкажіть про себе</h2>
        <p className="mt-2 text-ink-500">Ці дані потрібні, щоб підібрати розмір і щоб співробітник знайшов вашу бронь.</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Імʼя" error={e('firstName')}>
          <TextInput name="firstName" autoComplete="given-name" value={value.firstName} invalid={!!e('firstName')} onChange={(ev) => onChange({ firstName: ev.target.value })} placeholder="Олена" />
        </Field>
        <Field label="Прізвище" error={e('lastName')}>
          <TextInput name="lastName" autoComplete="family-name" value={value.lastName} invalid={!!e('lastName')} onChange={(ev) => onChange({ lastName: ev.target.value })} placeholder="Коваленко" />
        </Field>
      </div>
      <Field label="Номер телефону" error={e('phone')} hint="Для звʼязку щодо вашої броні">
        <TextInput name="phone" type="tel" inputMode="tel" autoComplete="tel" value={value.phone} invalid={!!e('phone')} onChange={(ev) => onChange({ phone: ev.target.value })} placeholder="+380 50 123 45 67" />
      </Field>

      <div className="grid grid-cols-3 gap-3">
        <Field label="Зріст, см" error={e('heightCm')}>
          <TextInput name="heightCm" type="number" inputMode="numeric" min={90} max={220} value={value.heightCm} invalid={!!e('heightCm')} onChange={(ev) => onChange({ heightCm: ev.target.value })} placeholder="175" />
        </Field>
        <Field label="Вага, кг" error={e('weightKg')}>
          <TextInput name="weightKg" type="number" inputMode="numeric" min={15} max={180} value={value.weightKg} invalid={!!e('weightKg')} onChange={(ev) => onChange({ weightKg: ev.target.value })} placeholder="70" />
        </Field>
        <Field label="Нога, EU" error={e('footEu')}>
          <TextInput name="footEu" type="number" inputMode="decimal" step={0.5} min={25} max={52} value={value.footEu} invalid={!!e('footEu')} onChange={(ev) => onChange({ footEu: ev.target.value })} placeholder="42" />
        </Field>
      </div>
      {(e('heightCm') || e('weightKg') || e('footEu')) && <span className="sr-only">Перевірте виділені поля</span>}

      <fieldset>
        <legend className="label">Рівень катання</legend>
        <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup">
          {([1, 2, 3] as Level[]).map((l) => {
            const on = value.level === l;
            return (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange({ level: l })}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition sm:flex-col sm:items-start sm:gap-2 ${
                  on ? 'border-ink bg-ink text-white shadow-lift' : 'border-ink/12 bg-white hover:border-ink/40'
                }`}
              >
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
