'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api-client';
import { STATUS_LABEL, type BookingStatus } from '@/lib/types';

const HINT: Record<BookingStatus, string> = {
  pending: 'Ми отримали вашу бронь. Співробітник скоро її підтвердить.',
  confirmed: 'Бронь підтверджено. Спорядження закріплено за вами.',
  ready: 'Комплект підготовлено — підходьте у вибраний час і покажіть QR-код.',
  issued: 'Спорядження видано. Приємного катання! Повернення — до закриття прокату.',
  returned: 'Спорядження повернуто. Дякуємо, що обрали PLAY RENT!',
  cancelled: 'Бронювання скасовано. Ви можете створити нове.',
};

/** Автоматично оновлює статус кожні 8 секунд (опитування). */
export function StatusLive({ code, initial }: { code: string; initial: BookingStatus }) {
  const [status, setStatus] = useState(initial);
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(async () => {
      const r = await api<{ booking: { status: BookingStatus } }>(`/api/bookings/${code}`);
      if (r.ok && r.data.booking.status !== status) {
        setStatus(r.data.booking.status);
        router.refresh();
      }
    }, 8000);
    return () => clearInterval(t);
  }, [code, status, router]);
  return (
    <div className="rounded-2xl bg-frost-100 p-4 text-center text-sm text-ink-700" aria-live="polite">
      <div className="font-bold text-ink">{STATUS_LABEL[status]}</div>
      <p className="mt-1">{HINT[status]}</p>
    </div>
  );
}
