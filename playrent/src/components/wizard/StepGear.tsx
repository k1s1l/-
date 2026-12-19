'use client';
import Image from 'next/image';
import { EquipIcon } from '@/components/art/EquipIcon';
import { CATEGORIES, CATEGORY_LABEL, FULL_KIT, KIT_LABEL, type Category, type KitType } from '@/lib/types';
import { personLabel, type Person, type WizardState } from './state';
import { PersonAccordion } from './PersonAccordion';

const KIT_PHOTO: Record<KitType, string> = { ski: '/images/skier.jpg', snowboard: '/images/snowboard.jpg' };
const KIT_ADDONS: Record<KitType, Category[]> = { ski: ['goggles', 'protection'], snowboard: ['goggles', 'protection'] };

export function selectedCategories(s: Pick<Person, 'mode' | 'kitType' | 'addons' | 'customCats'>): Category[] {
  const raw = s.mode === 'kit' ? [...FULL_KIT[s.kitType], ...s.addons] : s.customCats;
  return CATEGORIES.filter((c) => raw.includes(c));
}

const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export function StepGearGroup({
  s, active, setActive, onPerson, onApplyAll,
}: {
  s: WizardState; active: number; setActive: (i: number) => void;
  onPerson: (i: number, p: Partial<Person>) => void; onApplyAll: (i: number) => void;
}) {
  const single = s.people.length === 1;
  return (
    <div className="space-y-6">
      <header>
        <h2 className="h-display text-2xl md:text-3xl">Що будете брати?</h2>
        <p className="mt-2 text-ink-500">
          {single ? 'Оберіть повний комплект або зберіть власний набір із окремих елементів.' : 'Для кожного учасника оберіть повний комплект або окремі елементи.'}
        </p>
      </header>
      <div className="space-y-3">
        {s.people.map((p, i) => {
          const n = selectedCategories(p).length;
          return (
            <PersonAccordion key={p.id} index={i} single={single} open={single || active === i} onToggle={() => setActive(active === i ? -1 : i)}
              title={personLabel(p, i)} subtitle={n ? `${p.mode === 'kit' ? 'Повний комплект' : 'Окремі елементи'} · ${n} поз.` : 'Нічого не обрано'} status={n ? 'ok' : 'warn'}>
              <StepGear s={p} onChange={(patch) => onPerson(i, patch)} />
              {!single && (
                <button type="button" onClick={() => onApplyAll(i)} className="btn btn-ice btn-sm mt-5 w-full">Застосувати цей набір до всіх учасників</button>
              )}
            </PersonAccordion>
          );
        })}
      </div>
    </div>
  );
}

export function StepGear({ s, onChange }: { s: Person; onChange: (p: Partial<Person>) => void }) {
  return (
    <div className="space-y-6">

      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-frost-100 p-1.5" role="tablist">
        {([['kit', 'Повний комплект'], ['custom', 'Окремі елементи']] as const).map(([m, label]) => (
          <button key={m} role="tab" aria-selected={s.mode === m} onClick={() => onChange({ mode: m })}
            className={`rounded-xl py-3 text-[15px] font-bold transition ${s.mode === m ? 'bg-white text-ink shadow-card' : 'text-ink-500 hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>

      {s.mode === 'kit' ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {(['ski', 'snowboard'] as KitType[]).map((k) => {
              const on = s.kitType === k;
              return (
                <button key={k} type="button" onClick={() => onChange({ kitType: k })} aria-pressed={on}
                  className={`group relative overflow-hidden rounded-3xl text-left transition ${on ? 'ring-4 ring-ink' : 'ring-1 ring-ink/10 hover:ring-ink/40'}`}>
                  <div className="relative aspect-[16/10]">
                    <Image src={KIT_PHOTO[k]} alt="" fill sizes="(min-width:640px) 400px, 100vw" className="object-cover transition duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent" />
                    {on && <span className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white text-ink animate-pop"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg></span>}
                    <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                      <div className="text-xl font-bold">{KIT_LABEL[k]}</div>
                      <div className="mt-0.5 text-[13px] text-white/80">{FULL_KIT[k].map((c) => CATEGORY_LABEL[c].toLowerCase()).join(' · ')}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <div>
            <p className="label">Додатково до комплекту</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {KIT_ADDONS[s.kitType].map((c) => (
                <CatTile key={c} c={c} on={s.addons.includes(c)} onClick={() => onChange({ addons: toggle(s.addons, c) })} />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div>
          <p className="label">Оберіть потрібні позиції</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {CATEGORIES.map((c) => (
              <CatTile key={c} c={c} big on={s.customCats.includes(c)} onClick={() => onChange({ customCats: toggle(s.customCats, c) })} />
            ))}
          </div>
          {s.customCats.includes('ski') && s.customCats.includes('snowboard') && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">Ви обрали і лижі, і сноуборд — зазвичай потрібно щось одне. Перевірте вибір.</p>
          )}
        </div>
      )}

      <p className="text-[13px] text-ink-400">
        Обрано позицій: <strong className="text-ink">{selectedCategories(s).length}</strong>
      </p>
    </div>
  );
}

function CatTile({ c, on, onClick, big = false }: { c: Category; on: boolean; onClick: () => void; big?: boolean }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`relative flex rounded-2xl border p-3.5 text-left transition ${big ? 'flex-col items-start gap-3 sm:min-h-[132px]' : 'items-center gap-3.5'} ${on ? 'border-ink bg-ink text-white shadow-lift' : 'border-ink/12 bg-white hover:border-ink/40'}`}>
      <span className={`grid shrink-0 place-items-center rounded-xl ${big ? 'h-12 w-12' : 'h-11 w-11'} ${on ? 'bg-white/15 text-white' : 'bg-frost-100 text-ink-700'}`}><EquipIcon category={c} className="h-7 w-7" /></span>
      <span className="text-[14.5px] font-bold leading-tight">{CATEGORY_LABEL[c]}</span>
      <span className={`absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full border text-white transition ${on ? 'border-white bg-white' : 'border-ink/20'}`}>
        {on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#0B1F3A" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>}
      </span>
    </button>
  );
}
