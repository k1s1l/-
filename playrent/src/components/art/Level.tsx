import type { Level } from '@/lib/types';

/** Позначки складності трас: ● зелена — початківець, ■ синя — середній, ◆ чорна — досвідчений. */
export function LevelMark({ level, className = 'h-4 w-4' }: { level: Level; className?: string }) {
  if (level === 1)
    return (
      <svg viewBox="0 0 16 16" className={className} aria-hidden>
        <circle cx="8" cy="8" r="7" fill="#1F8A5B" />
      </svg>
    );
  if (level === 2)
    return (
      <svg viewBox="0 0 16 16" className={className} aria-hidden>
        <rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="#2F5C97" />
      </svg>
    );
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden>
      <path d="M8 .8 15.2 8 8 15.2.8 8z" fill="#0B1F3A" />
    </svg>
  );
}
