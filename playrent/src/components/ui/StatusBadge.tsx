import { STATUS_LABEL, type BookingStatus } from '@/lib/types';

const STYLE: Record<BookingStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 ring-amber-200',
  confirmed: 'bg-frost-100 text-ink-700 ring-frost-300',
  ready: 'bg-pine/10 text-pine ring-pine/30',
  issued: 'bg-ink text-white ring-ink',
  returned: 'bg-ink/5 text-ink-500 ring-ink/10',
  cancelled: 'bg-signal/10 text-signal ring-signal/30',
};

export function StatusBadge({ status, className = '' }: { status: BookingStatus; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[12.5px] font-bold ring-1 ring-inset ${STYLE[status]} ${className}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {STATUS_LABEL[status]}
    </span>
  );
}
