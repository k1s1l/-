'use client';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api-client';
import { Field, Spinner, TextInput } from '@/components/ui/Field';
import { EquipIcon } from '@/components/art/EquipIcon';
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_SHORT, SIZE_UNIT, formatUAH, sizeText, type Category } from '@/lib/types';
import type { InventoryRow } from '@/lib/inventory-admin';

interface FormState {
  id?: number;
  category: Category;
  brand: string; name: string; description: string;
  sizeValue: string; sizeLabel: string;
  weightMin: string; weightMax: string; flex: string;
  levelMin: string; levelMax: string;
  pricePerDay: string; quantity: string;
}

const blank = (category: Category): FormState => ({
  category, brand: '', name: '', description: '', sizeValue: '', sizeLabel: '', weightMin: '', weightMax: '',
  flex: '', levelMin: '1', levelMax: '3', pricePerDay: '', quantity: '1',
});

const LABEL_CATS: Category[] = ['helmet', 'goggles', 'protection'];
const WEIGHT_CATS: Category[] = ['ski', 'snowboard'];
const FLEX_CATS: Category[] = ['ski_boots', 'snowboard_boots'];

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

export function InventoryManager({ rows }: { rows: InventoryRow[] }) {
  const router = useRouter();
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [flash, setFlash] = useState('');
  const [toDelete, setToDelete] = useState<InventoryRow | null>(null);

  const list = useMemo(() => rows.filter((r) => cat === 'all' || r.item.category === cat), [rows, cat]);
  const totals = useMemo(() => list.reduce((a, r) => ({ t: a.t + r.total, f: a.f + r.free, b: a.b + r.busy }), { t: 0, f: 0, b: 0 }), [list]);
  const note = (m: string) => { setFlash(m); setTimeout(() => setFlash(''), 3500); };

  const edit = (r: InventoryRow) => {
    const i = r.item;
    setError(''); setFieldErrors({});
    setForm({
      id: i.id, category: i.category, brand: i.brand, name: i.name, description: i.description,
      sizeValue: i.sizeValue?.toString() ?? '', sizeLabel: i.sizeLabel ?? '',
      weightMin: i.weightMin?.toString() ?? '', weightMax: i.weightMax?.toString() ?? '', flex: i.flex?.toString() ?? '',
      levelMin: String(i.levelMin), levelMax: String(i.levelMax), pricePerDay: String(i.pricePerDay), quantity: String(r.total),
    });
  };

  async function save() {
    if (!form) return;
    setBusy(true); setError(''); setFieldErrors({});
    const body = {
      category: form.category, brand: form.brand, name: form.name, description: form.description,
      sizeValue: LABEL_CATS.includes(form.category) ? null : num(form.sizeValue),
      sizeLabel: LABEL_CATS.includes(form.category) ? form.sizeLabel || null : null,
      weightMin: num(form.weightMin), weightMax: num(form.weightMax), flex: num(form.flex),
      levelMin: Number(form.levelMin), levelMax: Number(form.levelMax),
      pricePerDay: form.pricePerDay === '' ? NaN : Number(form.pricePerDay),
      quantity: form.quantity === '' ? NaN : Number(form.quantity),
    };
    const r = form.id
      ? await api(`/api/admin/inventory/${form.id}`, { method: 'PUT', body })
      : await api('/api/admin/inventory', { method: 'POST', body });
    setBusy(false);
    if (r.ok) { note(form.id ? 'Позицію оновлено' : 'Позицію додано'); setForm(null); router.refresh(); }
    else { setError(r.error.message); if (r.error.details) setFieldErrors(r.error.details as Record<string, string>); }
  }

  async function remove(r: InventoryRow) {
    setBusy(true);
    const res = await api(`/api/admin/inventory/${r.item.id}`, { method: 'DELETE' });
    setBusy(false);
    if (res.ok) { note('Позицію видалено'); setToDelete(null); router.refresh(); }
    else { setToDelete(null); setError(res.error.message); setTimeout(() => setError(''), 6000); }
  }

  async function unit(id: number, status: 'active' | 'maintenance') {
    const res = await api(`/api/admin/units/${id}`, { method: 'PATCH', body: { status } });
    if (res.ok) router.refresh(); else setError(res.error.message);
  }

  const set = (p: Partial<FormState>) => setForm((f) => (f ? { ...f, ...p } : f));
  const fe = (k: string) => fieldErrors[k];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-2xl md:text-3xl">Склад</h1>
          <p className="mt-1 text-sm text-ink-500">Усього <strong className="text-ink">{totals.t}</strong> · вільно сьогодні <strong className="text-pine">{totals.f}</strong> · зайнято <strong className="text-ink">{totals.b}</strong></p>
        </div>
        <button className="btn btn-primary" onClick={() => { setError(''); setFieldErrors({}); setForm(blank(cat === 'all' ? 'ski' : cat)); }} data-testid="add-item">+ Додати спорядження</button>
      </div>

      {flash && <p role="status" className="rounded-xl bg-pine/10 p-3 text-sm font-semibold text-pine">{flash}</p>}
      {error && !form && <p role="alert" className="rounded-xl bg-signal/10 p-3 text-sm font-medium text-signal">{error}</p>}

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {(['all', ...CATEGORIES] as const).map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-bold ${cat === c ? 'bg-ink text-white' : 'bg-white text-ink-600 ring-1 ring-ink/10'}`}>
            {c === 'all' ? 'Усе' : CATEGORY_SHORT[c]}
          </button>
        ))}
      </div>

      <ul className="space-y-2.5">
        {list.map((r) => {
          const i = r.item;
          const isOpen = open === i.id;
          return (
            <li key={i.id} className="card overflow-hidden" data-testid="inv-row">
              <div className="flex flex-wrap items-center gap-3 p-4 md:grid md:grid-cols-[1.6fr_.8fr_1.4fr_auto] md:gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-3 md:flex-none">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-frost-100 text-ink-700"><EquipIcon category={i.category} className="h-6 w-6" /></span>
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{i.brand} {i.name}</span>
                    <span className="block text-[12.5px] text-ink-500">{CATEGORY_LABEL[i.category]}{i.isDemo ? ' · демо' : ''}</span>
                  </span>
                </div>
                <div className="font-display text-lg font-semibold" title="Розмір">{sizeText(i.category, i.sizeValue, i.sizeLabel)}</div>
                <div className="flex items-center gap-4 text-[13px]">
                  <span><strong className="text-lg text-ink" data-testid="qty-total">{r.total}</strong> <span className="text-ink-500">усього</span></span>
                  <span><strong className="text-lg text-pine" data-testid="qty-free">{r.free}</strong> <span className="text-ink-500">вільно</span></span>
                  <span><strong className="text-lg text-ink-600">{r.busy}</strong> <span className="text-ink-500">зайнято</span></span>
                  {r.maintenance > 0 && <span><strong className="text-lg text-amber-700">{r.maintenance}</strong> <span className="text-ink-500">ремонт</span></span>}
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <button className="btn btn-ghost btn-sm" onClick={() => setOpen(isOpen ? null : i.id)} aria-expanded={isOpen}>Одиниці</button>
                  <button className="btn btn-ice btn-sm" onClick={() => edit(r)}>Змінити</button>
                  <button className="btn btn-danger btn-sm" onClick={() => setToDelete(r)} aria-label={`Видалити ${i.name}`}>Видалити</button>
                </div>
              </div>
              {isOpen && (
                <div className="border-t border-ink/[.06] bg-frost-50 p-4">
                  <p className="mb-3 text-[12.5px] text-ink-500">{formatUAH(i.pricePerDay)}/день · {i.description || 'без опису'}</p>
                  <div className="flex flex-wrap gap-2">
                    {r.units.map((u) => (
                      <div key={u.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px] ${u.status === 'maintenance' ? 'border-amber-300 bg-amber-50' : u.busyBooking ? 'border-ink/20 bg-white' : 'border-pine/30 bg-white'}`}>
                        <span className="font-display text-[11px] font-bold tracking-wider">{u.code}</span>
                        <span className={u.status === 'maintenance' ? 'font-semibold text-amber-700' : u.busyBooking ? 'font-semibold text-ink-600' : 'font-semibold text-pine'}>
                          {u.status === 'maintenance' ? 'ремонт' : u.busyBooking ? `зайнято · ${u.busyBooking}` : 'вільно'}
                        </span>
                        <button className="text-ink-400 underline hover:text-ink" onClick={() => unit(u.id, u.status === 'active' ? 'maintenance' : 'active')}>
                          {u.status === 'active' ? 'у ремонт' : 'повернути'}
                        </button>
                      </div>
                    ))}
                    {r.units.length === 0 && <span className="text-sm text-ink-500">Одиниць немає — збільште кількість.</span>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
        {list.length === 0 && <li className="card p-10 text-center text-ink-500">У цій категорії поки порожньо.</li>}
      </ul>

      {/* Видалення */}
      {toDelete && (
        <Modal onClose={() => setToDelete(null)} title="Видалити позицію?">
          <p className="text-sm text-ink-600">«{toDelete.item.brand} {toDelete.item.name}» ({sizeText(toDelete.item.category, toDelete.item.sizeValue, toDelete.item.sizeLabel)}) та всі її {toDelete.total} одиниць буде видалено зі складу. Якщо вона у активних бронюваннях — видалення буде заблоковано.</p>
          <div className="mt-5 flex gap-2.5">
            <button className="btn btn-danger flex-1" onClick={() => remove(toDelete)} disabled={busy} data-testid="confirm-delete">{busy && <Spinner />}Видалити</button>
            <button className="btn btn-ghost flex-1" onClick={() => setToDelete(null)}>Скасувати</button>
          </div>
        </Modal>
      )}

      {/* Додати / змінити */}
      {form && (
        <Modal onClose={() => setForm(null)} title={form.id ? 'Змінити позицію' : 'Нова позиція складу'} wide>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <Field label="Категорія">
              <select className="input" value={form.category} disabled={!!form.id} onChange={(e) => set({ category: e.target.value as Category })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Бренд" error={fe('brand')}><TextInput value={form.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="Karpat" /></Field>
              <Field label="Модель / назва" error={fe('name')}><TextInput value={form.name} invalid={!!fe('name')} onChange={(e) => set({ name: e.target.value })} placeholder="Easy Carve" data-testid="f-name" /></Field>
            </div>
            <Field label="Характеристики (опис)"><TextInput value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Коротко про модель" /></Field>
            <div className="grid grid-cols-2 gap-3">
              {LABEL_CATS.includes(form.category) ? (
                <Field label="Розмір (XS/S/M/L/XL, Junior/Adult)"><TextInput value={form.sizeLabel} onChange={(e) => set({ sizeLabel: e.target.value })} placeholder="M" /></Field>
              ) : (
                <Field label={`Розмір, ${SIZE_UNIT[form.category]}`} error={fe('sizeValue')}><TextInput type="number" inputMode="decimal" step="0.5" value={form.sizeValue} onChange={(e) => set({ sizeValue: e.target.value })} placeholder={FLEX_CATS.includes(form.category) ? '42' : '160'} data-testid="f-size" /></Field>
              )}
              <Field label="Ціна, ₴/день" error={fe('pricePerDay')}><TextInput type="number" inputMode="numeric" value={form.pricePerDay} invalid={!!fe('pricePerDay')} onChange={(e) => set({ pricePerDay: e.target.value })} placeholder="400" data-testid="f-price" /></Field>
            </div>
            {WEIGHT_CATS.includes(form.category) && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Вага райдера від, кг"><TextInput type="number" inputMode="numeric" value={form.weightMin} onChange={(e) => set({ weightMin: e.target.value })} /></Field>
                <Field label="до, кг" error={fe('weightMin')}><TextInput type="number" inputMode="numeric" value={form.weightMax} onChange={(e) => set({ weightMax: e.target.value })} /></Field>
              </div>
            )}
            {FLEX_CATS.includes(form.category) && (
              <Field label={form.category === 'ski_boots' ? 'Жорсткість (flex, 60–130)' : 'Жорсткість (1–10)'}><TextInput type="number" inputMode="numeric" value={form.flex} onChange={(e) => set({ flex: e.target.value })} /></Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Мін. рівень"><select className="input" value={form.levelMin} onChange={(e) => set({ levelMin: e.target.value })}><option value="1">Початківець</option><option value="2">Середній</option><option value="3">Досвідчений</option></select></Field>
              <Field label="Макс. рівень" error={fe('levelMin')}><select className="input" value={form.levelMax} onChange={(e) => set({ levelMax: e.target.value })}><option value="1">Початківець</option><option value="2">Середній</option><option value="3">Досвідчений</option></select></Field>
            </div>
            <Field label="Кількість одиниць" hint={form.id ? 'Зменшення можливе лише за рахунок одиниць без активних бронювань' : undefined} error={fe('quantity')}>
              <TextInput type="number" inputMode="numeric" min={0} value={form.quantity} onChange={(e) => set({ quantity: e.target.value })} data-testid="f-qty" />
            </Field>
            {error && <p role="alert" className="rounded-xl bg-signal/10 p-3 text-sm font-medium text-signal">{error}</p>}
            <div className="flex gap-2.5 pt-1">
              <button className="btn btn-primary flex-1" disabled={busy} data-testid="save-item">{busy && <Spinner />}Зберегти</button>
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Скасувати</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-lift animate-rise sm:rounded-[28px] sm:p-7 ${wide ? 'max-w-lg' : 'max-w-md'}`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="h-display text-lg">{title}</h2>
          <button onClick={onClose} aria-label="Закрити" className="grid h-9 w-9 place-items-center rounded-full bg-frost-100 text-lg">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}
