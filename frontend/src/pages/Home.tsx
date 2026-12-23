import { ArrowRight, Radar } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type Card, type Page, type Stats } from "../api";
import { Grid, GridSkeleton } from "../components/GiveawayCard";
import { useScan } from "../components/Layout";
import { Empty, Failed, useToast } from "../components/ui";
import { ago, n, plural } from "../lib";

function Shelf({ title, to, query, empty }: { title: string; to: string; query: string; empty: string }) {
  const r = useQuery({ queryKey: ["list", query], queryFn: () => api<Page<Card>>(`/giveaways?${query}`) });
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold tracking-tight">{title}</h2><Link to={to} className="inline-flex min-h-11 items-center gap-1.5 text-[15px] text-violet-ink hover:underline">Все <ArrowRight size={16} /></Link></div>
      {r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data ? <GridSkeleton /> : r.data.items.length ? <Grid items={r.data.items} /> : <Empty title="Пока пусто">{empty}</Empty>}
    </section>
  );
}

export default function Home() {
  const s = useQuery({ queryKey: ["stats"], queryFn: () => api<Stats>("/stats"), refetchInterval: 30000 });
  const [since, setSince] = useState<string>(), scan = useScan(since), qc = useQueryClient(), toast = useToast();
  const start = useMutation({
    mutationFn: () => api<{ queued: number; started_at: string }>("/scan", "POST"),
    onSuccess: (d) => { setSince(d.started_at); toast(d.queued ? `В очереди ${d.queued} ${plural(d.queued, "задача", "задачи", "задач")}` : "Поиск уже идёт"); qc.invalidateQueries({ queryKey: ["scan"] }); },
    onError: (e) => toast(e.message, true),
  });
  const d = s.data, c = scan.data, left = (c?.pending ?? 0) + (c?.running ?? 0), busy = left > 0, all = left + (since ? c?.done ?? 0 : 0);
  const rows: [string, number | undefined, string][] = [
    ["Всего найдено", d?.total, "/giveaways?status=all"], ["Завершены", d?.ended, "/history"], ["С Telegram Stars", d?.stars, "/stars?status=all"], ["С NFT", d?.nft, "/nft?status=all"],
    ["Новые за 24 часа", d?.new_24h, "/giveaways?sort=newest"], ["Закончатся за 24 часа", d?.ending_soon, "/giveaways?ends=24&sort=ending"], ["Проверенных источников", d?.verified_sources, "/giveaways?verdict=verified&status=all"],
  ];
  return (
    <>
      <section className="grid grid-cols-1 overflow-hidden rounded-3xl border border-line bg-panel lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex min-w-0 flex-col justify-between gap-8 bg-violet p-6 text-[#0d0a1c] sm:p-8">
          <div>
            <h1 className="text-lg font-semibold">Сейчас можно участвовать</h1>
            <Link to="/giveaways" className="mt-1 block w-fit text-[88px] leading-none font-bold tracking-[-0.05em] sm:text-[120px]" data-testid="active">{d ? n(d.active) : "—"}</Link>
            <p className="mt-3 max-w-[34ch] text-[15px] leading-relaxed font-medium">{d ? `${plural(d.active, "Публичный конкурс", "Публичных конкурса", "Публичных конкурсов")} из ${n(d.sources_total)} ${plural(d.sources_total, "источника", "источников", "источников")}. Опасных найдено: ${n(d.dangerous)}, они отмечены отдельно.` : "Загружаем базу…"}</p>
          </div>
          <div>
            <button type="button" onClick={() => start.mutate()} disabled={start.isPending} className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#0d0a1c] px-5 text-base font-medium text-white transition hover:bg-black active:scale-[.98] sm:w-auto"><Radar size={20} className={busy ? "animate-spin [animation-duration:3s]" : ""} />Искать сейчас</button>
            <div className="mt-4 min-h-[42px] text-sm font-medium" aria-live="polite">
              {busy ? <>{since && <div className="h-1.5 overflow-hidden rounded-full bg-[#0d0a1c]/20"><div className="h-full rounded-full bg-[#0d0a1c] transition-[width] duration-700" style={{ width: `${Math.max(3, ((all - left) / Math.max(1, all)) * 100)}%` }} /></div>}<p className="num mt-2 truncate">Осталось задач: {left}{since && `, найдено: ${c?.found ?? 0}`}{c?.now[0] && ` · ${c.now[0]}`}</p></>
                : <p>{since && c ? `Поиск завершён, новых конкурсов: ${c.found}` : `Последний скан: ${ago(c?.last_scan_at ?? null)}. Дальше поиск идёт сам.`}</p>}
            </div>
          </div>
        </div>
        {s.error && !d ? <div className="p-6"><Failed error={s.error} retry={() => s.refetch()} /></div> :
          <dl className="grid grid-cols-2 gap-px bg-line">
            {rows.map(([l, v, to], i) => <Link key={l} to={to} className={`flex flex-col justify-between gap-3 bg-panel p-4 transition hover:bg-raised sm:px-6 sm:py-5 ${i === 0 ? "col-span-2" : ""}`}><dt className="text-sm text-soft">{l}</dt><dd className={`leading-none font-semibold tracking-tight ${i === 0 ? "text-5xl" : "text-3xl"}`}>{v === undefined ? "—" : n(v)}</dd></Link>)}
          </dl>}
      </section>
      <Shelf title="Скоро закончатся" to="/giveaways?sort=ending" query="sort=ending&status=active&per_page=4&demo=false&ends_known=true" empty="У активных конкурсов сейчас нет близких сроков." />
      <Shelf title="Новые" to="/giveaways" query="sort=newest&status=active&per_page=8&demo=false" empty="Нажмите «Искать сейчас» или подождите: первый скан занимает несколько минут." />
    </>
  );
}
