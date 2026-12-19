import type { Category } from '@/lib/types';

/** Власний набір ліній-іконок спорядження (stroke = currentColor). */
export function EquipIcon({ category, className = 'h-10 w-10' }: { category: Category; className?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      {category === 'ski' && (
        <g {...p}>
          <path d="M9 40 36 6c1.6-1.8 4 .3 3 2L14 42c-1.2 1.4-5.3 1.2-5-2z" />
          <path d="M20 42 41 14" opacity=".55" />
          <path d="M22 26l5 4M28 18l5 4" />
        </g>
      )}
      {category === 'snowboard' && (
        <g {...p}>
          <rect x="17" y="3" width="14" height="42" rx="7" />
          <path d="M17 15h14M17 33h14" />
          <rect x="20" y="19" width="8" height="3" rx="1" />
          <rect x="20" y="26" width="8" height="3" rx="1" />
        </g>
      )}
      {category === 'ski_boots' && (
        <g {...p}>
          <path d="M16 5h13v18l11 6c2 1 3 3 3 5v5H11V5z" />
          <path d="M16 12h13M16 18h13" />
          <path d="M11 38h32" />
          <path d="M33 27l4 2" />
        </g>
      )}
      {category === 'snowboard_boots' && (
        <g {...p}>
          <path d="M15 6h14v15l10 5c2 1 4 3 4 6v6H10V6z" />
          <path d="M18 11h8M18 16h8M18 21h8" />
          <path d="M10 38h33" />
        </g>
      )}
      {category === 'helmet' && (
        <g {...p}>
          <path d="M6 28C6 15 14 8 24 8s18 7 18 20v3H6z" />
          <path d="M6 31h36" />
          <path d="M16 12v7M24 8v11M32 12v7" opacity=".55" />
          <path d="M33 31v6c0 2-1 3-3 3h-3" />
        </g>
      )}
      {category === 'poles' && (
        <g {...p}>
          <path d="M12 4 33 42" />
          <path d="M36 4 15 42" />
          <circle cx="33" cy="40" r="3.2" />
          <circle cx="15" cy="40" r="3.2" />
          <path d="M10 5c-1.5 0-2 2 0 3M38 5c1.5 0 2 2 0 3" />
        </g>
      )}
      {category === 'goggles' && (
        <g {...p}>
          <path d="M6 18c0-3 2-5 5-5h26c3 0 5 2 5 5v9c0 4-3 7-7 7h-5c-2 0-3-1-4-3-1 2-2 3-4 3h-5c-4 0-7-3-7-7z" />
          <path d="M3 20v6M45 20v6" />
          <path d="M13 20c4-2 9-2 12 0" opacity=".55" />
        </g>
      )}
      {category === 'protection' && (
        <g {...p}>
          <path d="M24 5 8 10v13c0 10 7 17 16 20 9-3 16-10 16-20V10z" />
          <path d="M24 14v22M16 20h16M17 28h14" opacity=".6" />
        </g>
      )}
    </svg>
  );
}
