import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { getDb } from '@/lib/db';
import { getBookingByCode } from '@/lib/bookings';
import { publicBooking } from '@/lib/public';
import { bookingQr } from '@/lib/qr';
import { BookingTicket } from '@/components/BookingTicket';
import { StatusLive } from '@/components/StatusLive';
import { DemoStrip, SiteHeader } from '@/components/SiteShell';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Статус бронювання' };

export default async function BookingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = getBookingByCode(getDb(), decodeURIComponent(code));
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
  return (
    <>
      <DemoStrip />
      <SiteHeader />
      <main className="contours min-h-[80dvh] px-5 py-10">
        {b ? (
          <div className="mx-auto max-w-md space-y-6">
            <BookingTicket b={publicBooking(b)} qr={await bookingQr(b.code, origin)} />
            <StatusLive code={b.code} initial={b.status} />
            <Link href="/book" className="btn btn-ghost w-full">Нове бронювання</Link>
          </div>
        ) : (
          <div className="card mx-auto max-w-md p-8 text-center">
            <h1 className="h-display text-2xl">Бронювання не знайдено</h1>
            <p className="mt-3 text-ink-500">Перевірте номер: <strong>{decodeURIComponent(code)}</strong>. Формат — PR-XXXXXX.</p>
            <Link href="/" className="btn btn-primary mt-6">На головну</Link>
          </div>
        )}
      </main>
    </>
  );
}
