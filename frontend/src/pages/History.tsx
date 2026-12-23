import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type ChangeRow } from "../api";
import { Chip, Demo, Empty, Failed, Spinner, Title } from "../components/ui";
import { ago, changeValue, FIELD } from "../lib";
import { Results } from "./List";

const TABS = [["found", "Найденные", "sort=newest"], ["ended", "Завершённые", "sort=newest&status=ended&status=results&status=deleted"], ["results", "С объявленными победителями", "sort=newest&status=results"], ["changes", "Изменения условий", ""]] as const;
function Changes() {
  const r = useQuery({ queryKey: ["changes"], queryFn: () => api<ChangeRow[]>("/changes?limit=100"), refetchInterval: 60000 });
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  if (!r.data) return <Spinner />;
  if (!r.data.length) return <Empty title="Изменений пока не было">Приложение перечитывает активные публикации. Если организатор поменяет приз, срок или условия, здесь появится запись «было и стало».</Empty>;
  return <ul>{r.data.map((c) => <li key={c.id} className="grid gap-2 border-t border-line py-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-8"><div><Link to={`/giveaways/${c.giveaway_id}`} className="font-medium hover:underline">{c.is_demo && <Demo />} {c.title}</Link><p className="mt-1 text-sm text-mute">{c.source_title} · {ago(c.at)}</p></div><div className="text-[15px]"><p className="text-sm text-mute">{FIELD[c.field] ?? c.field}</p>{c.field === "text" ? c.new : <><s className="line-clamp-4 whitespace-pre-line text-mute">{changeValue(c.field, c.old)}</s><p className="line-clamp-4 whitespace-pre-line">{changeValue(c.field, c.new)}</p></>}</div></li>)}</ul>;
}
export default function History() {
  const [sp, set] = useSearchParams(), tab = TABS.find((t) => t[0] === sp.get("tab")) ?? TABS[0], [page, setPage] = useState(1);
  return (
    <>
      <Title sub="Всё, что нашло приложение, включая завершённые и удалённые публикации. Имена победителей мы не храним: они есть в оригинале.">История</Title>
      <div className="no-bar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">{TABS.map(([k, l]) => <Chip key={k} on={tab[0] === k} onClick={() => { set({ tab: k }, { replace: true }); setPage(1); }}>{l}</Chip>)}</div>
      {tab[0] === "changes" ? <Changes /> : <Results key={tab[0]} query={`${tab[2]}&page=${page}`} onPage={(p) => { setPage(p); window.scrollTo(0, 0); }} empty={<Empty title="Здесь пока пусто">Записи появятся, когда организаторы подведут итоги.</Empty>} />}
    </>
  );
}
