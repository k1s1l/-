export function LogoMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#0B1F3A" />
      <path d="M4 24 12 11l5 7 3-4 8 10z" fill="#DCEDF9" />
      <path d="m12 11 2.6 3.6L12 16.4 9.6 14z" fill="#fff" />
      <circle cx="23.5" cy="9" r="2" fill="#FF6B3D" />
    </svg>
  );
}

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className={`font-display text-[15px] font-bold tracking-[.08em] ${light ? 'text-white' : 'text-ink'}`}>
        PLAY<span className={light ? 'text-frost-300' : 'text-ink-500'}> RENT</span>
      </span>
    </span>
  );
}
