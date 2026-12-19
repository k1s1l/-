'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { Spinner } from '@/components/ui/Field';
import { STATUSES, STATUS_LABEL, type BookingStatus } from '@/lib/types';

const FLOW: Partial<Record<BookingStatus, { to: BookingStatus; label: string }>> = {
  pending: { to: 'confirmed', label: 'Підтвердити бронювання' },
  confirmed: { to: 'ready', label: 'Комплект готовий до видачі' },
  ready: { to: 'issued', label: 'Видати спорядження' },
  issued: { to: 'returned', label: 'Прийняти повернення' },
};

export function StatusActions({ id, status, note }: { id: number; status: BookingStatus; note: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [staffNote, setStaffNote] = useState(note);
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function change(to: BookingStatus) {
    setBusy(true); setError(''); setOk('');
    const r = await api(`/api/admin/bookings/${id}`, { method: 'PATCH', body: { status: to, staffNote } });
    setBusy(false); setConfirmCancel(false);
    if (r.ok) { setOk(`Статус змінено: «${STATUS_LABEL[to]}»`); router.refresh(); }
    else setError(r.error.message);
  }
  const next = FLOW[status];
  return (
    <section className="card space-y-4 p-5" aria-label="Керування статусом">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {next && (
          <button className="btn btn-primary flex-1 sm:flex-none" disabled={busy} onClick={() => change(next.to)} data-testid="primary-action">
            {busy && <Spinner />}{next.label}
          </button>
        )}
        {status !== 'cancelled' && status !== 'returned' && (
          confirmCancel ? (
            <span className="flex items-center gap-2">
              <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => change('cancelled')} data-testid="confirm-cancel">Так, скасувати</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmCancel(false)}>Ні</button>
            </span>
          ) : (
            <button className="btn btn-danger" onClick={() => setConfirmCancel(true)} disabled={busy} data-testid="cancel">Скасувати бронь</button>
          )
        )}
        <label className="flex items-center gap-2 text-sm sm:ml-auto">
          <span className="text-ink-500">Змінити статус:</span>
          <select aria-label="Статус" value={status} disabled={busy} onChange={(e) => change(e.target.value as BookingStatus)} className="input !min-h-[42px] !w-auto !py-2 !text-[14px] font-semibold">
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
      </div>
      <div>
        <label className="label" htmlFor="note">Нотатка співробітника</label>
        <textarea id="note" value={staffNote} onChange={(e) => setStaffNote(e.target.value)} maxLength={500} rows={2} placeholder="Напр.: налаштовано DIN, видано рукавички…" className="input" />
        <p className="mt-1 text-[12px] text-ink-400">Зберігається разом зі зміною статусу.</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-signal/10 p-3 text-sm font-medium text-signal">{error}</p>}
      {ok && <p role="status" className="rounded-xl bg-pine/10 p-3 text-sm font-medium text-pine">{ok}</p>}
      <p className="text-[12.5px] text-ink-500">Скасування або повернення автоматично звільняє обладнання. Відновлення бронювання перевіряє, що одиниці досі вільні.</p>
    </section>
  );
}
