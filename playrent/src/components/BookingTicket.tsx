import { StatusBadge } from './ui/StatusBadge';
import { CATEGORY_LABEL, formatUAH, type BookingStatus, type Category } from '@/lib/types';
import { daysWord, formatDateRange } from '@/lib/dates';

export interface TicketData {
  code: string;
  status: BookingStatus;
  firstName: string;
  startDate: string;
  endDate: string;
  days: number;
  pickupTime: string;
  total: number;
  items: { category: Category; name: string; sizeText: string }[];
  people?: { name: string; role: string; items: { category: Category; name: string; sizeText: string }[] }[];
  isDemo?: boolean;
}

/** «Квиток на підйомник» — картка броні з QR-кодом. */
export function BookingTicket({ b, qr }: { b: TicketData; qr: string }) {
  const dead = b.status === 'cancelled' || b.status === 'returned';
  return (
    <div className="mx-auto w-full max-w-md animate-pop">
      <div className="overflow-hidden rounded-[28px] bg-white shadow-lift ring-1 ring-ink/10">
        <div className="relative bg-ink px-6 pb-7 pt-6 text-white">
          <div className="flex items-center justify-between">
            <span className="font-display text-[13px] font-bold tracking-[.12em]">PLAY</span>
            <StatusBadge status={b.status} className="!bg-white !text-ink !ring-white" />
          </div>
          <p className="mt-6 text-[12px] font-semibold uppercase tracking-[.16em] text-frost-300">Номер бронювання</p>
          <p className="h-display mt-1 text-[34px] leading-none tracking-wider" data-testid="booking-code">{b.code}</p>
        </div>
        {/* перфорація */}
        <div className="relative h-0">
          <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-snow ring-1 ring-ink/10" />
          <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-snow ring-1 ring-ink/10" />
          <div className="absolute inset-x-5 top-0 border-t-2 border-dashed border-ink/15" />
        </div>
        <div className="px-6 pb-6 pt-8">
          <div className={`mx-auto w-fit rounded-2xl border border-ink/10 bg-white p-3 ${dead ? 'opacity-40 grayscale' : ''}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={`QR-код бронювання ${b.code}`} width={196} height={196} className="h-48 w-48" />
          </div>
          <p className="mt-3 text-center text-[13px] text-ink-500">Покажіть QR-код або номер співробітнику прокату</p>
          <dl className="mt-5 space-y-2.5 text-[14.5px]">
            <div className="flex justify-between gap-4"><dt className="text-ink-500">Гість</dt><dd className="font-semibold">{b.firstName}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-500">Період</dt><dd className="text-right font-semibold">{formatDateRange(b.startDate, b.endDate)}<span className="block text-[12px] font-medium text-ink-400">{daysWord(b.days)}</span></dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-500">Отримання</dt><dd className="font-semibold">{b.pickupTime}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-500">Вартість</dt><dd className="font-semibold">{formatUAH(b.total)}</dd></div>
          </dl>
          {b.people && b.people.length > 1 ? (
            <div className="mt-4 space-y-3 border-t border-ink/[.07] pt-4 text-[13.5px]">
              <p className="text-[12px] font-bold uppercase tracking-wider text-ink-500">Учасників: {b.people.length}</p>
              {b.people.map((p, k) => (
                <div key={k} className="rounded-2xl bg-frost-50 p-3">
                  <p className="font-bold">{p.name}{p.role ? <span className="font-medium text-ink-500"> · {p.role}</span> : null}</p>
                  <ul className="mt-1.5 space-y-1">
                    {p.items.map((i, n) => (
                      <li key={n} className="flex justify-between gap-3"><span className="text-ink-500">{CATEGORY_LABEL[i.category]}</span><span className="text-right font-semibold">{i.sizeText}</span></li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
          <ul className="mt-4 space-y-1.5 border-t border-ink/[.07] pt-4 text-[13.5px]">
            {b.items.map((i, k) => (
              <li key={k} className="flex justify-between gap-3"><span className="text-ink-500">{CATEGORY_LABEL[i.category]}</span><span className="text-right font-semibold">{i.name} <span className="text-ink-400">· {i.sizeText}</span></span></li>
            ))}
          </ul>
          )}
        </div>
      </div>
    </div>
  );
}
