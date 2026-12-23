import { Play, Plus, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Query } from "../api";
import { Button, Chip, Failed, Spinner, Switch, Title, useToast } from "../components/ui";
import { ago, LANG, n, openMode } from "../lib";

interface Log { id: number; at: string; level: string; component: string; message: string }
const Block = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => <section className="grid gap-x-12 gap-y-5 border-t border-line py-8 lg:grid-cols-[280px_minmax(0,1fr)]"><div><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1.5 text-sm text-mute">{note}</p></div><div className="min-w-0">{children}</div></section>;
export default function Settings() {
  const qc = useQueryClient(), toast = useToast(), [text, setText] = useState(""), [lang, setLang] = useState("ru"), [mode, setMode] = useState(openMode);
  const r = useQuery({ queryKey: ["queries"], queryFn: () => api<Query[]>("/queries"), refetchInterval: 15000 }), logs = useQuery({ queryKey: ["logs"], queryFn: () => api<Log[]>("/logs?limit=30"), refetchInterval: 30000 });
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<{ auth_required: boolean }>("/auth/me") });
  const fresh = () => qc.invalidateQueries({ queryKey: ["queries"] }), bad = (e: Error) => toast(e.message, true);
  const add = useMutation({ mutationFn: () => api("/queries", "POST", { text, language: lang }), onSuccess: () => { toast("Запрос добавлен, уже ищем"); setText(""); fresh(); }, onError: bad });
  const act = useMutation({ mutationFn: ({ p, m, b }: { p: string; m: string; b?: unknown; ok?: string }) => api(p, m, b), onSuccess: (_, v) => { if (v.ok) toast(v.ok); fresh(); }, onError: bad });
  const logout = useMutation({ mutationFn: () => api("/auth/logout", "POST"), onSuccess: () => location.reload() });
  return (
    <>
      <Title>Настройки</Title>
      <Block title="Поисковые запросы" note="По каждому запросу приложение ищет новые каналы в каталогах и конкурсы внутри уже известных источников. Повтор раз в 6 часов.">
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate(); }} className="mb-4 flex flex-wrap gap-2"><input value={text} onChange={(e) => setText(e.target.value)} minLength={3} maxLength={120} required placeholder="Например: розыгрыш Steam Deck" aria-label="Новый запрос" className="min-h-11 min-w-0 flex-[1_1_220px] rounded-xl border border-line bg-panel px-3.5 placeholder:text-mute" /><select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Язык" className="min-h-11 rounded-xl border border-line bg-panel px-3">{Object.entries(LANG).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><Button type="submit" kind="primary" disabled={add.isPending}><Plus size={18} />Добавить</Button></form>
        {r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data ? <Spinner /> : <ul>{r.data.map((q) => <li key={q.id} className="flex items-center gap-1 border-t border-line py-2"><div className="mr-auto min-w-0"><p className="truncate">{q.text}</p><p className="num text-[13px] text-mute">{LANG[q.language]} · {ago(q.last_run_at)} · новых найдено: {n(q.found_total)}</p></div><button type="button" aria-label={`Запустить «${q.text}»`} className="grid size-11 shrink-0 place-items-center rounded-xl text-soft hover:bg-raised" onClick={() => act.mutate({ p: `/queries/${q.id}/run`, m: "POST", ok: "Запрос запущен" })}><Play size={17} /></button>{!q.builtin && <button type="button" aria-label={`Удалить «${q.text}»`} className="grid size-11 shrink-0 place-items-center rounded-xl text-soft hover:bg-raised hover:text-bad" onClick={() => act.mutate({ p: `/queries/${q.id}`, m: "DELETE", ok: "Запрос удалён" })}><Trash2 size={17} /></button>}<Switch label={`Запрос «${q.text}»`} on={q.enabled} onChange={(v) => act.mutate({ p: `/queries/${q.id}`, m: "PATCH", b: { enabled: v } })} /></li>)}</ul>}
      </Block>
      <Block title="Открытие публикаций" note="Telegram откроется с вашей собственной сессией. Приложение её не видит и никогда не просит пароль, код или QR.">
        <div className="flex flex-wrap gap-2">{([["web", "В браузере, t.me"], ["app", "В приложении Telegram"]] as const).map(([k, l]) => <Chip key={k} on={mode === k} onClick={() => { localStorage.setItem("gh:open", k); setMode(k); }}>{l}</Chip>)}</div>
        <p className="mt-4 max-w-[60ch] text-sm text-mute">Приложение не подписывает вас на каналы, не нажимает «Участвовать» и ничего не отправляет от вашего имени.</p>
      </Block>
      <Block title="Уведомления и источники" note="Настраиваются в своих разделах."><div className="flex flex-wrap gap-x-6 text-violet-ink"><Link to="/notifications" className="py-2 hover:underline">Telegram-бот и категории</Link><Link to="/sources" className="py-2 hover:underline">Частота обновления источников</Link></div></Block>
      <Block title="Журнал" note="Предупреждения и ошибки сканирования за 30 дней.">{!logs.data ? <Spinner /> : !logs.data.length ? <p className="text-mute">Ошибок не было.</p> : <ul className="max-h-80 overflow-y-auto text-sm">{logs.data.map((l) => <li key={l.id} className="border-t border-line py-2.5"><span className={l.level === "error" ? "text-bad" : "text-warn"}>{l.level === "error" ? "Ошибка" : "Внимание"}</span> <span className="num text-mute">{ago(l.at)}</span><p className="mt-0.5 text-soft">{l.message}</p></li>)}</ul>}</Block>
      {me.data?.auth_required && <Block title="Сеанс" note="Вход хранится в защищённой cookie 30 дней."><Button onClick={() => logout.mutate()}>Выйти</Button></Block>}
    </>
  );
}
