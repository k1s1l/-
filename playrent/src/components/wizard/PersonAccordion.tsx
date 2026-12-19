'use client';
import type { ReactNode } from 'react';

export type PersonStatus = 'ok' | 'warn' | 'idle';

/** Згортана картка учасника — щоб групи з 10–30 осіб лишались зручними. */
export function PersonAccordion({
  index, title, subtitle, status, open, onToggle, single, children, actions,
}: {
  index: number; title: string; subtitle?: string; status: PersonStatus; open: boolean; onToggle: () => void;
  single: boolean; children: ReactNode; actions?: ReactNode;
}) {
  if (single) return <div>{children}</div>;
  return (
    <section className={`overflow-hidden rounded-3xl border bg-white transition ${open ? 'border-ink/25 shadow-lift' : 'border-ink/[.08] shadow-card'}`} data-testid="person-card">
      <div className="flex items-center gap-2 pr-3">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 p-4 text-left">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold ${status === 'ok' ? 'bg-pine text-white' : status === 'warn' ? 'bg-signal text-white' : 'bg-frost-100 text-ink-700'}`}>
            {status === 'ok' ? '✓' : status === 'warn' ? '!' : index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold leading-tight">{title}</span>
            {subtitle && <span className="block truncate text-[12.5px] text-ink-500">{subtitle}</span>}
          </span>
          <svg className={`h-5 w-5 shrink-0 text-ink-400 transition ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
        </button>
        {actions}
      </div>
      {open && <div className="border-t border-ink/[.06] p-4 pt-5 animate-rise">{children}</div>}
    </section>
  );
}
