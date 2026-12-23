import { BadgeCheck, Plus } from "lucide-react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, type KindInfo, type Page, type Source } from "../api";
import { Button, Chip, Empty, Failed, Spinner, Switch, Title, useToast } from "../components/ui";
import { ago, compact, KIND, n } from "../lib";

const EVERY = [0, 5, 15, 30, 60, 180, 360, 720, 1440];
const every = (m: number) => (m === 0 ? "Автоматически" : m < 60 ? `Раз в ${m} мин` : `Раз в ${m / 60} ч`);
export default function Sources() {
  const qc = useQueryClient(), toast = useToast(), [state, setState] = useState("productive"), [q, setQ] = useState(""), [page, setPage] = useState(1), [kind, setKind] = useState("telegram"), [handle, setHandle] = useState("");
  const kinds = useQuery({ queryKey: ["kinds"], queryFn: () => api<KindInfo[]>("/sources/kinds"), refetchInterval: 20000 });
  const list = useQuery({ queryKey: ["sources", state, q, page], queryFn: () => api<Page<Source>>(`/sources?state=${state}&page=${page}${q ? `&q=${encodeURIComponent(q)}` : ""}`), placeholderData: keepPreviousData, refetchInterval: 20000 });
  const fresh = () => { qc.invalidateQueries({ queryKey: ["sources"] }); qc.invalidateQueries({ queryKey: ["kinds"] }); }, bad = (e: Error) => { toast(e.message, true); fresh(); };
  const add = useMutation({ mutationFn: () => api("/sources", "POST", { kind, handle }), onSuccess: () => { toast("Источник добавлен, сканируем"); setHandle(""); fresh(); }, onError: bad });
  const patch = useMutation({ mutationFn: ({ id, ...b }: { id: number; enabled?: boolean; trusted?: boolean; interval_minutes?: number }) => api(`/sources/${id}`, "PATCH", b), onSuccess: fresh, onError: bad });
  const submit = (e: FormEvent) => { e.preventDefault(); if (handle.trim()) add.mutate(); };
  return (
    <>
      <Title sub="Читаем только публичные страницы и открытые API. Новые каналы приложение находит само: по каталогам и ссылкам внутри конкурсов.">Источники</Title>
      {kinds.data && <ul className="mb-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 xl:grid-cols-3">
        {kinds.data.map((k) => <li key={k.kind} className="bg-panel p-5"><p className="flex items-center gap-2 font-medium"><i className={`size-2 rounded-full ${k.configured ? "bg-good" : "bg-mute"}`} />{k.label}<span className="num ml-auto text-sm font-normal text-soft">{k.configured ? `${n(k.giveaways)} найдено` : "Нужен ключ"}</span></p><p className="mt-2 text-sm text-mute">{k.note}</p><p className="num mt-2 text-sm text-soft">{k.configured ? `Лент: ${n(k.sources)}, скан: ${ago(k.last_scanned_at)}` : `Добавьте в .env: ${k.needs.join(", ")}`}</p></li>)}
      </ul>}
      <h2 className="mb-4 text-xl font-semibold tracking-tight">Каналы и ленты</h2>
      <form onSubmit={submit} className="mb-4 flex flex-wrap gap-2">
        <select aria-label="Тип источника" value={kind} onChange={(e) => setKind(e.target.value)} className="min-h-11 rounded-xl border border-line bg-panel px-3"><option value="telegram">Telegram</option><option value="reddit">Reddit</option><option value="mastodon">Mastodon</option></select>
        <input value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={120} aria-label="Адрес источника" placeholder={kind === "telegram" ? "@channel или t.me/channel" : kind === "reddit" ? "r/giveaways" : "#giveaway"} className="min-h-11 min-w-0 flex-[1_1_200px] rounded-xl border border-line bg-panel px-3.5 placeholder:text-mute" />
        <Button type="submit" kind="primary" disabled={add.isPending || !handle.trim()}><Plus size={18} />Добавить</Button>
      </form>
      <div className="mb-4 flex flex-wrap items-center gap-2">{[["productive", "Рабочие"], ["all", "Все"], ["errors", "С ошибками"], ["disabled", "Отключённые"]].map(([k, l]) => <Chip key={k} on={state === k} onClick={() => { setState(k); setPage(1); }}>{l}</Chip>)}<input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Найти источник" aria-label="Найти источник" className="min-h-10 min-w-0 flex-[1_1_180px] rounded-full border border-line bg-transparent px-4 placeholder:text-mute" /></div>
      {list.error ? <Failed error={list.error} retry={() => list.refetch()} /> : !list.data ? <Spinner /> : !list.data.items.length ? <Empty title="Ничего не найдено" /> :
        <ul>{list.data.items.map((s) => (
          <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 border-t border-line py-4 lg:grid-cols-[minmax(0,1fr)_170px_130px_auto]">
            <div className="flex min-w-0 items-center gap-3">
              {s.has_avatar ? <img src={`/api/sources/${s.id}/avatar`} alt="" loading="lazy" className="size-10 shrink-0 rounded-full bg-raised" /> : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-raised text-soft" aria-hidden>{(s.title || s.handle)[0]?.toUpperCase()}</span>}
              <div className="min-w-0"><a href={s.url} target="_blank" rel="noopener noreferrer" className="block truncate font-medium hover:underline">{s.title || s.handle}{s.platform_verified && <BadgeCheck size={15} className="ml-1 inline text-blue" aria-label="Подтверждён платформой" />}</a>
                <p className="num truncate text-sm text-mute">{KIND[s.kind]}{s.subscribers !== null && ` · ${compact(s.subscribers)}`} · <Link to={`/giveaways?status=all&source_id=${s.id}`} className="text-soft hover:underline">конкурсов: {n(s.giveaways)}</Link></p>{s.last_error && <p className="text-sm text-bad">{s.last_error}</p>}</div>
            </div>
            {s.crawl ? <select aria-label="Частота обновления" value={s.interval_minutes ?? 0} onChange={(e) => patch.mutate({ id: s.id, interval_minutes: +e.target.value })} className="order-3 min-h-10 w-full rounded-lg border border-line bg-panel px-2 lg:order-none">{[...new Set([...EVERY.filter((m) => !m || m >= s.min_interval), s.interval_minutes ?? 0])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{every(m)}</option>)}</select> : <span className="order-3 text-sm text-mute lg:order-none">Через общую ленту</span>}
            <button type="button" aria-pressed={s.trusted} onClick={() => patch.mutate({ id: s.id, trusted: !s.trusted })} className={`order-4 min-h-10 rounded-lg px-3 text-sm lg:order-none ${s.trusted ? "bg-good/15 text-good" : "bg-raised text-soft hover:text-ink"}`}>{s.trusted ? "Доверяю" : "Доверять"}</button>
            <Switch label={`Сканировать ${s.title || s.handle}`} on={s.enabled} onChange={(v) => patch.mutate({ id: s.id, enabled: v })} />
          </li>))}</ul>}
      {list.data && list.data.pages > 1 && <div className="mt-6 flex items-center justify-center gap-4"><Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Назад</Button><span className="num text-sm text-soft">{page} из {list.data.pages}</span><Button disabled={page >= list.data.pages} onClick={() => setPage(page + 1)}>Вперёд</Button></div>}
    </>
  );
}
