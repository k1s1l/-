import { ChevronLeft, ChevronRight } from "lucide-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type ReactNode, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { api, type Card, type Page } from "../api";
import { Filters, toApi } from "../components/Filters";
import { Grid, GridSkeleton } from "../components/GiveawayCard";
import { Button, Empty, Failed, Title } from "../components/ui";
import { n, plural } from "../lib";

export function Results({ query, empty, onPage }: { query: string; empty: ReactNode; onPage: (p: number) => void }) {
  const r = useQuery({ queryKey: ["list", query], queryFn: () => api<Page<Card>>(`/giveaways?${query}`), placeholderData: keepPreviousData });
  const base = useRef<number | undefined>(undefined);
  if (r.data && base.current === undefined) base.current = Math.max(0, ...r.data.items.map((g) => g.id));
  if (r.error && !r.data) return <Failed error={r.error} retry={() => r.refetch()} />;
  if (!r.data) return <GridSkeleton />;
  const { items, total, page, pages } = r.data;
  if (!items.length) return <>{empty}</>;
  return (
    <div className={r.isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
      <p className="num mb-4 text-sm text-mute" data-testid="total">{n(total)} {plural(total, "конкурс", "конкурса", "конкурсов")}</p>
      <Grid items={items} since={base.current} />
      {pages > 1 && <nav aria-label="Страницы" className="mt-8 flex items-center justify-center gap-4"><Button aria-label="Назад" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={18} /></Button><span className="num text-sm text-soft">{page} из {pages}</span><Button aria-label="Вперёд" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight size={18} /></Button></nav>}
    </div>
  );
}
export default function List({ title, sub, fixed = {}, lockPrize }: { title: string; sub?: string; fixed?: Record<string, string>; lockPrize?: boolean }) {
  const [sp, set] = useSearchParams(), query = toApi(sp, fixed);
  const total = useQuery<Page<Card>>({ queryKey: ["list", query], enabled: false }).data?.total;
  return (
    <>
      <Title sub={sub}>{title}</Title>
      <Filters lockPrize={lockPrize} total={total} />
      <Results query={query} onPage={(p) => { set((s) => { const x = new URLSearchParams(s); x.set("page", String(p)); return x; }); window.scrollTo(0, 0); }}
        empty={<Empty title="По этим фильтрам ничего нет">Уберите часть фильтров или выберите в них «Показать все статусы»: по умолчанию видны только конкурсы, которые ещё идут.</Empty>} />
    </>
  );
}
