import { ArrowUpRight, Users } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Card, PrizeType } from "../api";
import { compact, dt, KIND, n, plural, postHref, PRIZE, span, STATUS, usd } from "../lib";
import { btn, Demo, FavButton, VerdictBadge } from "./ui";

export function useNow(ms = 30000) {
  const [now, set] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** Полоса времени: сколько уже прошло от публикации до итогов. */
export function Fuse({ g }: { g: Card }) {
  const now = useNow();
  if (g.status !== "active") return <p className="text-sm text-mute">{STATUS[g.status]}{g.ends_at && g.status !== "unknown" ? ` · ${dt(g.ends_at)}` : ""}</p>;
  if (!g.ends_at) return <p className="text-sm text-mute">Дата окончания: неизвестно</p>;
  const start = +new Date(g.published_at), end = +new Date(g.ends_at), left = end - now, hot = left < 864e5;
  const done = Math.min(100, Math.max(2, ((now - start) / Math.max(1, end - start)) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm"><span className={`num font-medium ${hot ? "text-warn" : "text-ink"}`}>{left > 0 ? `Осталось ${span(left)}` : "Подводят итоги"}</span><time className="num text-mute" dateTime={g.ends_at}>{dt(g.ends_at)}</time></div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" aria-hidden><div className={`h-full rounded-full ${hot ? "bg-warn" : "bg-violet"}`} style={{ width: `${done}%` }} /></div>
    </div>
  );
}

export function Plate({ type, className = "", size = 40 }: { type: PrizeType; className?: string; size?: number }) {
  const { icon: I, tint } = PRIZE[type];
  return <div className={`grid place-items-center ${className}`} style={{ background: `color-mix(in oklab, ${tint} 13%, #15151b)`, color: tint }} aria-hidden><I size={size} strokeWidth={1.5} /></div>;
}
export function Picture({ g, className }: { g: Card; className: string }) {
  const [bad, set] = useState(false);
  return g.has_image && !bad ? <img src={`/api/giveaways/${g.id}/image`} alt="" loading="lazy" decoding="async" onError={() => set(true)} className={`${className} bg-raised object-cover`} /> : <Plate type={g.prize_type} className={className} />;
}

export const GiveawayCard = memo(function GiveawayCard({ g, fresh }: { g: Card; fresh?: boolean }) {
  const types = [...new Set([g.prize_type, ...g.prizes.map((p) => p.type)])].slice(0, 2);
  return (
    <article className={`enter group flex flex-col overflow-hidden rounded-2xl border bg-panel transition-colors hover:border-mute/60 ${g.verdict === "dangerous" ? "border-bad/50" : "border-line"} ${fresh ? "fresh" : ""}`}>
      <Link to={`/giveaways/${g.id}`} className="relative block" tabIndex={-1} aria-hidden><Picture g={g} className="aspect-[2/1] w-full" />{g.is_demo && <span className="absolute top-3 left-3"><Demo /></span>}</Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[13px] text-soft">{types.map((t) => { const { icon: I, label, tint } = PRIZE[t]; return <span key={t} className="inline-flex items-center gap-1.5"><I size={14} style={{ color: tint }} aria-hidden />{label}</span>; })}</div>
          <div className="-mt-2 -mr-2"><FavButton id={g.id} on={g.favorite} /></div>
        </div>
        <div>
          <p className={`line-clamp-2 text-xl leading-snug font-semibold tracking-tight ${g.prize_text ? "" : "text-mute"}`}>{g.prize_text ?? "Приз неизвестен"}</p>
          {g.prize_usd !== null && g.prize_usd >= 0.5 && !g.prizes.some((p) => p.unit === "USD") && <p className="num mt-0.5 text-sm text-mute">{usd(g.prize_usd)}</p>}
          <h3 className="mt-2 text-[15px] leading-snug text-soft"><Link to={`/giveaways/${g.id}`} className="line-clamp-2 hover:text-ink">{g.title}</Link></h3>
        </div>
        <div className="mt-auto flex flex-col gap-3 pt-1">
          <div className="flex items-center gap-2 text-sm">
            <span className="min-w-0 truncate text-soft">{g.source.title || g.source.handle}</span>
            <span className="num shrink-0 text-mute">{g.source.subscribers !== null ? compact(g.source.subscribers) : KIND[g.source.kind]}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="num inline-flex items-center gap-1.5 text-sm text-soft"><Users size={15} aria-hidden />{g.winners_count ? `${n(g.winners_count)} ${plural(g.winners_count, "победитель", "победителя", "победителей")}` : "Победителей: неизвестно"}</span>
            <VerdictBadge v={g.verdict} />
          </div>
          <Fuse g={g} />
          <div className="flex gap-2">
            <Link to={`/giveaways/${g.id}`} className={`${btn("quiet")} flex-1`}>Подробнее</Link>
            <a href={postHref(g.url)} target="_blank" rel="noopener noreferrer" className={btn("quiet")} aria-label="Открыть оригинал" title="Открыть оригинал"><span className="sm:hidden xl:inline">Оригинал</span><ArrowUpRight size={18} /></a>
          </div>
        </div>
      </div>
    </article>
  );
});
export const Grid = ({ items, since }: { items: Card[]; since?: number }) => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{items.map((g) => <GiveawayCard key={g.id} g={g} fresh={since !== undefined && g.id > since} />)}</div>
);
export const GridSkeleton = () => <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-busy>{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-[420px] animate-pulse rounded-2xl bg-panel" />)}</div>;
