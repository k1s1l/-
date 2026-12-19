/** Лагідний сніг (чистий CSS). Позиції детерміновані — без розбіжностей гідратації. */
export function Snow({ count = 26 }: { count?: number }) {
  const flakes = Array.from({ length: count }, (_, i) => {
    const r = (n: number) => ((i * 9301 + n * 49297) % 233280) / 233280;
    return {
      left: `${(r(1) * 100).toFixed(1)}%`,
      size: 2 + r(2) * 4,
      dur: 9 + r(3) * 12,
      delay: -r(4) * 18,
      dx: `${Math.round((r(5) - 0.5) * 80)}px`,
      op: 0.35 + r(6) * 0.5,
    };
  });
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {flakes.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            left: f.left, width: f.size, height: f.size, opacity: f.op,
            animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`,
            ['--dx' as string]: f.dx,
          }}
        />
      ))}
    </div>
  );
}
