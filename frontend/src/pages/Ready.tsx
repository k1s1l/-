import { ArrowUpRight } from "lucide-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type Page, type PrizeType, type Ready as R } from "../api";
import { Fuse } from "../components/GiveawayCard";
import { btn, Button, Chip, Empty, Failed, FavButton, Spinner, Title, VerdictBadge } from "../components/ui";
import { n, plural, postHref, PRIZE } from "../lib";

const TYPES: PrizeType[] = ["stars", "nft", "gifts", "ton", "money"];

function Item({ g }: { g: R }) {
  return (
    <article className="grid gap-6 border-t border-line py-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]" data-testid="ready">
      <div className="flex min-w-0 flex-col gap-3">
        <h2 className="text-xl leading-snug font-semibold tracking-tight"><Link to={`/giveaways/${g.id}`} className="hover:underline">{g.prize_text}</Link></h2>
        <p className="line-clamp-2 text-[15px] text-soft">{g.title}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-soft">
          <span className="truncate">{g.source.title || g.source.handle}</span>
          <span className="num">{g.winners_count ? `${n(g.winners_count)} ${plural(g.winners_count, "победитель", "победителя", "победителей")}` : "Победителей: неизвестно"}</span>
          <VerdictBadge v={g.verdict} />
        </div>
        <Fuse g={g} />
        <div className="mt-1 flex flex-wrap gap-2"><a href={postHref(g.url)} target="_blank" rel="noopener noreferrer" className={btn("primary")}>Открыть оригинал <ArrowUpRight size={18} /></a><FavButton id={g.id} on={g.favorite} label /></div>
      </div>
      <div className="min-w-0">
        <h3 className="mb-2 font-medium">Что сделать</h3>
        <ol className="flex flex-col gap-2">{g.steps.map((s, i) => <li key={i} className="flex gap-3 text-[15px] text-soft"><span className="num w-4 shrink-0 text-mute">{i + 1}</span>{s.url ? <a href={postHref(s.url)} target="_blank" rel="noopener noreferrer" className="min-w-0 break-words text-violet-ink hover:underline">{s.text}</a> : <span className="min-w-0">{s.text}</span>}</li>)}</ol>
        {g.conditions.length > 0 && <details className="mt-4 text-[15px]"><summary className="min-h-11 cursor-pointer py-2.5 text-soft hover:text-ink">Условия словами организатора</summary><ul className="flex flex-col gap-2 text-soft">{g.conditions.map((c, i) => <li key={i} className="break-words">{c}</li>)}</ul></details>}
      </div>
    </article>
  );
}

export default function Ready() {
  const [prize, setPrize] = useState<PrizeType | "">(""), [page, setPage] = useState(1);
  const q = `/ready?page=${page}${prize ? `&prize=${prize}` : ""}`;
  const r = useQuery({ queryKey: ["ready", q], queryFn: () => api<Page<R>>(q), placeholderData: keepPreviousData, refetchInterval: 60000 });
  const pick = (t: PrizeType | "") => { setPrize(t); setPage(1); };
  return (
    <>
      <Title sub="Известны приз, срок и правила, а оплаты, личных данных и подозрительных условий не нашлось. Это не гарантия честности организатора. Подписки и заявки оформляете вы сами.">Готовы к участию</Title>
      <div className="mb-5 flex flex-wrap gap-2"><Chip on={!prize} onClick={() => pick("")}>Все</Chip>{TYPES.map((t) => <Chip key={t} on={prize === t} onClick={() => pick(t)}>{PRIZE[t].label}</Chip>)}</div>
      {r.error && !r.data ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data ? <Spinner /> : !r.data.items.length ? <Empty title="Сейчас таких конкурсов нет"><p>Список обновится, когда поиск найдёт подходящие.</p></Empty> : (
        <>
          <p className="num mb-4 text-sm text-mute" data-testid="total">{n(r.data.total)} {plural(r.data.total, "конкурс", "конкурса", "конкурсов")}</p>
          {r.data.items.map((g) => <Item key={g.id} g={g} />)}
          {r.data.pages > 1 && <nav aria-label="Страницы" className="flex items-center justify-center gap-4 border-t border-line pt-6"><Button disabled={page <= 1} onClick={() => { setPage(page - 1); window.scrollTo(0, 0); }}>Назад</Button><span className="num text-sm text-soft">{page} из {r.data.pages}</span><Button disabled={page >= r.data.pages} onClick={() => { setPage(page + 1); window.scrollTo(0, 0); }}>Вперёд</Button></nav>}
        </>
      )}
    </>
  );
}
