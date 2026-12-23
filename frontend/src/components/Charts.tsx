import { useState } from "react";
import { day, n } from "../lib";

/** Столбцы по дням, одна серия: подпись не нужна, заголовок уже говорит, что показано. */
export function Columns({ data, color, unit }: { data: { date: string; value: number }[]; color: string; unit: string }) {
  const [hover, set] = useState<number | null>(null);
  const max = Math.max(4, ...data.map((d) => d.value)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find((s) => max / s <= 4) ?? 5000, top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step), cur = hover === null ? null : data[hover];
  return (
    <div>
      <div className="relative h-52 pl-9">
        {ticks.map((t) => <div key={t} className="absolute right-0 left-9 border-t border-line" style={{ bottom: `${(t / top) * 100}%` }}><span className="num absolute right-full -translate-y-1/2 pr-2 text-xs whitespace-nowrap text-mute">{n(t)}</span></div>)}
        <div className="relative flex h-full items-end" onPointerLeave={() => set(null)}>
          {data.map((d, i) => (
            <div key={d.date} className="flex h-full flex-1 items-end justify-center" onPointerEnter={() => set(i)} onPointerDown={() => set(i)}>
              <div className="w-[calc(100%-2px)] max-w-6 rounded-t transition-opacity" style={{ height: `${(d.value / top) * 100}%`, background: color, opacity: hover === null || hover === i ? 1 : 0.45 }} />
            </div>
          ))}
        </div>
        {cur && <div role="status" className="num pointer-events-none absolute -top-2 z-10 rounded-lg border border-line bg-raised px-3 py-1.5 text-sm whitespace-nowrap shadow-lg" style={{ left: `clamp(2.5rem, ${((hover! + 0.5) / data.length) * 100}%, calc(100% - 9rem))` }}><b className="font-semibold">{n(cur.value)}</b> <span className="text-mute">{unit} · {day(cur.date)}</span></div>}
      </div>
      <div className="num mt-2 flex justify-between pl-9 text-xs text-mute"><span>{day(data[0].date)}</span><span>{day(data[data.length >> 1].date)}</span><span>{day(data[data.length - 1].date)}</span></div>
      <details className="mt-3 text-sm text-mute"><summary className="w-fit py-1 hover:text-soft">Таблицей</summary><div className="mt-2 max-h-48 overflow-y-auto"><table className="num w-full"><tbody>{data.map((d) => <tr key={d.date} className="border-t border-line"><td className="py-1">{day(d.date)}</td><td className="text-right text-soft">{n(d.value)}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}
export function Bars({ rows, color, total }: { rows: { key: string; label: string; value: number }[]; color: string; total?: number }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-3.5">
      {rows.map((r) => (
        <li key={r.key} title={total ? `${r.label}: ${Math.round((r.value / total) * 100)}% всех конкурсов` : undefined}>
          <p className="mb-1.5 truncate text-sm text-soft">{r.label}</p>
          <div className="flex items-center gap-2.5"><div className="h-2.5 min-w-1 rounded-r" style={{ width: `${(r.value / max) * 82}%`, background: color }} /><span className="num text-sm font-medium">{n(r.value)}</span></div>
        </li>
      ))}
    </ul>
  );
}
