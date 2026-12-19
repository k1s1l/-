'use client';
import Link from 'next/link';
import { useState } from 'react';
import { BookingTicket } from '@/components/BookingTicket';
import type { Created } from './state';

export function Success({ created, onNew }: { created: Created; onNew: () => void }) {
  const [copied, setCopied] = useState(false);
  const b = created.booking;
  return (
    <div className="space-y-6 text-center">
      <div>
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-pine text-white animate-pop">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>
        </div>
        <h2 className="h-display text-2xl md:text-3xl">Бронювання створено!</h2>
        <p className="mx-auto mt-2 max-w-md text-ink-500">
          Статус — «Очікує підтвердження». Співробітник підтвердить бронь і підготує комплект до {b.pickupTime}. Збережіть QR-код.
        </p>
      </div>
      <BookingTicket b={{ ...b, people: b.people.map((p) => ({ name: `${p.firstName} ${p.lastName}`, role: p.role, items: p.items })) }} qr={created.qr} />
      <div className="mx-auto flex max-w-md flex-col gap-2.5 sm:flex-row">
        <button className="btn btn-ice flex-1" onClick={async () => { await navigator.clipboard?.writeText(b.code).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>
          {copied ? 'Скопійовано ✓' : 'Скопіювати номер'}
        </button>
        <a className="btn btn-ghost flex-1" href={created.qr} download={`play-rent-${b.code}.svg`}>Завантажити QR</a>
      </div>
      <div className="mx-auto flex max-w-md flex-col gap-2.5">
        <Link href={`/booking/${b.code}`} className="btn btn-primary">Відстежувати статус броні</Link>
        <button className="text-sm font-semibold text-ink-500 hover:text-ink" onClick={onNew}>Створити ще одне бронювання</button>
      </div>
    </div>
  );
}
