import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { api, type PrizeType, type Stats as S, type Verdict } from "../api";
import { Bars, Columns } from "../components/Charts";
import { Chip, Failed, Spinner, Title } from "../components/ui";
import { KIND, n, PRIZE, TOPIC, VERDICT } from "../lib";

const V = "#9887ef";
const Panel = ({ title, note, children, wide }: { title: string; note?: string; children: ReactNode; wide?: boolean }) => <section className={`rounded-2xl border border-line bg-panel p-5 sm:p-6 ${wide ? "lg:col-span-2" : ""}`}><h2 className="font-semibold">{title}</h2>{note && <p className="mt-1 text-sm text-mute">{note}</p>}<div className="mt-6">{children}</div></section>;
export default function Stats() {
  const [days, set] = useState(30), r = useQuery({ queryKey: ["stats", days], queryFn: () => api<S>(`/stats?days=${days}`), placeholderData: (p) => p });
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  if (!r.data) return <Spinner />;
  const d = r.data, sum = (k: "published" | "ended") => d.per_day.reduce((a, x) => a + x[k], 0);
  return (
    <>
      <Title sub="Только реальные публикации: DEMO-записи в расчёт не входят." right={<div className="flex gap-2">{[14, 30, 60].map((x) => <Chip key={x} on={days === x} onClick={() => set(x)}>{x} дней</Chip>)}</div>}>Статистика</Title>
      <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
        {[["Всего в базе", d.total], ["Идут сейчас", d.active], ["Завершены", d.ended], ["С подтверждёнными итогами", d.results]].map(([l, v]) => <div key={l} className="bg-panel p-5"><p className="text-sm text-soft">{l}</p><p className="num mt-2 text-3xl font-semibold tracking-tight">{n(v as number)}</p></div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Найдено по дням публикации" note={`${n(sum("published"))} за ${days} дней`}><Columns data={d.per_day.map((x) => ({ date: x.date, value: x.published }))} color={V} unit="конкурсов" /></Panel>
        <Panel title="Завершилось по дням" note={`${n(sum("ended"))} за ${days} дней`}><Columns data={d.per_day.map((x) => ({ date: x.date, value: x.ended }))} color={V} unit="завершено" /></Panel>
        <Panel title="По типу приза" note="Один конкурс может разыгрывать призы разных типов"><Bars color={V} total={d.total} rows={d.by_type.map((x) => ({ key: x.key, label: PRIZE[x.key as PrizeType]?.label ?? x.key, value: x.count }))} /></Panel>
        <Panel title="По источнику"><Bars color={V} total={d.total} rows={d.by_kind.map((x) => ({ key: x.key, label: KIND[x.key as keyof typeof KIND] ?? x.key, value: x.count }))} /></Panel>
        <Panel title="По тематике"><Bars color={V} total={d.total} rows={d.by_topic.map((x) => ({ key: x.key, label: TOPIC[x.key] ?? x.key, value: x.count }))} /></Panel>
        <Panel title="По результату проверки"><Bars color={V} total={d.total} rows={(["verified", "review", "insufficient", "dangerous"] as Verdict[]).map((k) => ({ key: k, label: VERDICT[k].label, value: d.by_verdict.find((x) => x.key === k)?.count ?? 0 }))} /></Panel>
        <Panel title="Самые активные организаторы" wide><Bars color={V} total={d.total} rows={d.top_sources.map((x) => ({ key: String(x.id), label: `${x.title} · ${KIND[x.kind]}`, value: x.count }))} /></Panel>
      </div>
    </>
  );
}
