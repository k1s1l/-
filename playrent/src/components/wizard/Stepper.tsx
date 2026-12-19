import { STEP_NAMES } from './state';

export function Stepper({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  return (
    <nav aria-label="Кроки бронювання" className="mx-auto max-w-3xl px-5">
      <ol className="relative flex items-center justify-between">
        <div className="absolute left-4 right-4 top-1/2 h-[3px] -translate-y-1/2 rounded bg-frost-100" />
        <div
          className="absolute left-4 top-1/2 h-[3px] -translate-y-1/2 rounded bg-ink transition-all duration-500"
          style={{ width: `calc((100% - 2rem) * ${step / (STEP_NAMES.length - 1)})` }}
        />
        {STEP_NAMES.map((n, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={n} className="relative z-10">
              <button
                type="button"
                disabled={!done}
                onClick={() => onJump(i)}
                aria-current={active ? 'step' : undefined}
                aria-label={`Крок ${i + 1}: ${n}`}
                className={`grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold transition-all duration-300 ${
                  active ? 'scale-110 bg-ink text-white ring-4 ring-frost-200' : done ? 'bg-ink text-white' : 'bg-frost-100 text-ink-400'
                }`}
              >
                {done ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>
                ) : (
                  i + 1
                )}
              </button>
              <span className={`absolute left-1/2 top-10 hidden -translate-x-1/2 whitespace-nowrap text-[12px] font-semibold sm:block ${active ? 'text-ink' : 'text-ink-400'}`}>{n}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-center text-sm font-semibold text-ink-600 sm:mt-9 sm:hidden">
        Крок {step + 1} з {STEP_NAMES.length}: <span className="text-ink">{STEP_NAMES[step]}</span>
      </p>
    </nav>
  );
}
