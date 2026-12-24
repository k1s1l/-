import { Bell, ClipboardCheck, ChartNoAxesColumn, Compass, Ellipsis, Gem, Heart, History, Radar, Search, Settings, Star, TowerControl } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { api, type ScanStatus } from "../api";
import { ago, plural } from "../lib";
import { Sheet, useToast } from "./ui";

const NAV = [
  { to: "/", label: "Обзор", icon: Compass }, { to: "/giveaways", label: "Конкурсы", icon: Search }, { to: "/ready", label: "Готовы к участию", icon: ClipboardCheck }, { to: "/stars", label: "Telegram Stars", icon: Star },
  { to: "/nft", label: "NFT Gifts", icon: Gem }, { to: "/favorites", label: "Избранное", icon: Heart }, { to: "/history", label: "История", icon: History },
  { to: "/stats", label: "Статистика", icon: ChartNoAxesColumn }, { to: "/notifications", label: "Уведомления", icon: Bell }, { to: "/sources", label: "Источники", icon: TowerControl },
  { to: "/settings", label: "Настройки", icon: Settings },
];
const TABS = [0, 1, 2, 5];

/** Опрашивает сервер; когда появились новые записи, обновляет открытые списки. */
export function useScan(since?: string) {
  return useQuery({
    queryKey: ["scan", since ?? ""], queryFn: () => api<ScanStatus>(`/scan/status${since ? `?since=${encodeURIComponent(since)}` : ""}`),
    refetchInterval: (q) => ((q.state.data?.pending ?? 0) + (q.state.data?.running ?? 0) > 0 ? 4000 : 15000),
  });
}
function LiveUpdates() {
  const { data } = useScan(), qc = useQueryClient(), toast = useToast(), seen = useRef<number | null>(null);
  useEffect(() => {
    if (!data) return;
    if (seen.current !== null && data.latest_id > seen.current) {
      const k = data.latest_id - seen.current;
      toast(`${k} ${plural(k, "новый конкурс", "новых конкурса", "новых конкурсов")} в базе`);
      qc.invalidateQueries({ predicate: (q) => ["list", "ready", "stats", "notes"].includes(q.queryKey[0] as string) });
    }
    seen.current = data.latest_id;
  }, [data, qc, toast]);
  return null;
}

export default function Layout() {
  const { data } = useScan(), [more, setMore] = useState(false), loc = useLocation();
  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [loc.pathname]);
  const busy = (data?.running ?? 0) > 0;
  return (
    <div className="mx-auto lg:grid lg:max-w-[1680px] lg:grid-cols-[232px_minmax(0,1fr)]">
      <LiveUpdates />
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line px-3 py-5 lg:flex">
        <Link to="/" className="mb-6 flex items-center gap-2.5 px-3 text-[17px] font-semibold tracking-tight"><Radar size={24} className="text-violet" aria-hidden />Giveaway Hunter</Link>
        <nav className="flex flex-col gap-0.5" aria-label="Разделы">
          {NAV.map(({ to, label, icon: I }) => <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition ${isActive ? "bg-raised font-medium text-ink" : "text-soft hover:text-ink"}`}><I size={19} aria-hidden />{label}</NavLink>)}
        </nav>
        <Link to="/sources" className="mt-auto rounded-xl px-3 py-3 text-[13px] text-mute hover:text-soft">
          <span className="flex items-center gap-2 text-soft"><i className={`size-2 rounded-full ${data?.worker_alive ? "bg-good" : "bg-bad"} ${busy ? "animate-pulse" : ""}`} />{!data ? "Нет связи" : busy ? "Идёт поиск" : data.worker_alive ? "Поиск работает" : "Поиск остановлен"}</span>
          <span className="mt-1 block">Последний скан: {ago(data?.last_scan_at ?? null)}</span>
        </Link>
      </aside>
      <main className="min-w-0 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pt-8 lg:pb-12"><Outlet /></main>
      <nav aria-label="Разделы" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-bg/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
        {TABS.map((i) => { const { to, label, icon: I } = NAV[i]; return <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `flex min-h-15 flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? "text-violet-ink" : "text-mute"}`}><I size={22} aria-hidden />{to === "/ready" ? "Готовы" : label}</NavLink>; })}
        <button type="button" onClick={() => setMore(true)} className="flex min-h-15 flex-col items-center justify-center gap-1 text-[11px] font-medium text-mute"><Ellipsis size={22} aria-hidden />Ещё</button>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title="Разделы">
        {NAV.filter((_, i) => !TABS.includes(i)).map(({ to, label, icon: I }) => <Link key={to} to={to} onClick={() => setMore(false)} className="flex min-h-14 items-center gap-4 border-b border-line text-[17px] last:border-0"><I size={21} className="text-soft" aria-hidden />{label}</Link>)}
      </Sheet>
    </div>
  );
}
