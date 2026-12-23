import { ArrowUpRight, Bot as BotIcon, Copy } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type Bot, type Note } from "../api";
import { Plate } from "../components/GiveawayCard";
import { btn, Button, Chip, Demo, Empty, Failed, Spinner, Switch, Title, useToast } from "../components/ui";
import { ago, dt, n, postHref } from "../lib";

const HINT: Record<string, string> = { new: "Все новые, включая Stars и NFT", ending: "Меньше трёх часов до конца", changed: "Приз, срок, условия, число победителей", danger: "Просят деньги, пароль, код или seed-фразу" };
function BotPanel() {
  const qc = useQueryClient(), toast = useToast(), r = useQuery({ queryKey: ["bot"], queryFn: () => api<Bot>("/bot"), refetchInterval: 10000 });
  const bad = (e: Error) => toast(e.message, true), done = () => { qc.invalidateQueries({ queryKey: ["bot"] }); qc.invalidateQueries({ queryKey: ["notes"] }); };
  const link = useMutation({ mutationFn: () => api<{ url: string; command: string }>("/bot/link", "POST"), onError: bad });
  const test = useMutation({ mutationFn: () => api<{ chats: number }>("/bot/test", "POST"), onSuccess: (d) => { toast(d.chats ? "Тестовое DEMO-уведомление отправляется" : "DEMO-уведомление создано, но чат ещё не привязан", !d.chats); done(); }, onError: bad });
  const save = useMutation({ mutationFn: (v: { id: string; enabled: boolean; events: Record<string, boolean> }) => api(`/bot/chats/${v.id}`, "PATCH", { enabled: v.enabled, events: v.events }), onSuccess: done, onError: bad });
  const drop = useMutation({ mutationFn: (id: string) => api(`/bot/chats/${id}`, "DELETE"), onSuccess: () => { toast("Чат отвязан"); done(); }, onError: bad });
  if (!r.data) return r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : <Spinner />;
  const b = r.data;
  return (
    <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
      <h2 className="flex items-center gap-2.5 font-semibold"><BotIcon size={20} aria-hidden />Telegram-бот{b.emulator && <span className="rounded bg-warn px-1.5 py-0.5 text-[11px] font-bold text-black">DEMO · эмулятор</span>}</h2>
      <p className="mt-2 flex items-center gap-2 text-[15px] text-soft"><i className={`size-2 shrink-0 rounded-full ${b.alive ? "bg-good" : "bg-bad"}`} />{b.alive ? `@${b.username} на связи. За сутки отправлено: ${b.sent_24h}` : b.configured ? "Токен задан, но процесс бота не запущен" : "Не настроен"}</p>
      {!b.configured && <p className="mt-3 text-sm text-mute">Получите токен у @BotFather, добавьте TELEGRAM_BOT_TOKEN в .env и запустите процесс бота. Подробности в docs/TELEGRAM_BOT.md.</p>}
      {b.alive && <div className="mt-5 flex flex-wrap gap-2"><Button kind="primary" onClick={() => link.mutate()} disabled={link.isPending}>Привязать чат</Button><Button onClick={() => test.mutate()} disabled={test.isPending}>Отправить тест</Button></div>}
      {link.data && <div className="enter mt-4 rounded-xl bg-raised p-4 text-sm"><p>Откройте ссылку или отправьте боту команду. Код действует 10 минут и один раз.</p><p className="mt-2 flex items-center gap-2"><code className="min-w-0 truncate" data-testid="link-code">{link.data.command}</code><button type="button" aria-label="Скопировать" className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-line" onClick={() => navigator.clipboard.writeText(link.data.command).then(() => toast("Скопировано"), () => toast("Не удалось скопировать", true))}><Copy size={16} /></button></p><a href={link.data.url} target="_blank" rel="noopener noreferrer" className={`${btn()} mt-3 bg-line`}>Открыть в Telegram</a></div>}
      {b.chats.map((c) => {
        const set = (k: string, v: boolean) => save.mutate({ id: c.chat_id, enabled: c.enabled, events: { ...c.events, [k]: v } });
        return (
          <div key={c.chat_id} className="mt-6 border-t border-line pt-4">
            <div className="flex items-center justify-between"><p className="num text-[15px]">Чат …{c.chat_id.slice(-4)}</p><Switch label="Уведомления в этот чат" on={c.enabled} onChange={(v) => save.mutate({ id: c.chat_id, enabled: v, events: c.events })} /></div>
            <div className={c.enabled ? "" : "opacity-50"}>{Object.entries(b.events).map(([k, l]) => <div key={k} className="flex min-h-12 items-center justify-between gap-4 py-1.5"><span className="text-[15px]">{l}{HINT[k] && <span className="block text-[13px] text-mute">{HINT[k]}</span>}</span><Switch label={l} on={c.events[k]} onChange={(v) => set(k, v)} /></div>)}
              <div className="flex min-h-12 items-center justify-between gap-4 border-t border-line py-2"><span className="text-[15px]">Сроки, изменения и итоги только по избранному</span><Switch label="Только избранное" on={c.events.favorites_only} onChange={(v) => set("favorites_only", v)} /></div></div>
            <button type="button" onClick={() => drop.mutate(c.chat_id)} className="mt-1 min-h-11 text-sm text-bad hover:underline">Отвязать чат</button>
          </div>);
      })}
    </section>
  );
}
export default function Notifications() {
  const [ev, set] = useState(""), r = useQuery({ queryKey: ["notes", ev], queryFn: () => api<Note[]>(`/notifications${ev ? `?event=${ev}` : ""}`), refetchInterval: 10000 });
  return (
    <>
      <Title sub="Лента событий. Их же получает Telegram, если привязан чат.">Уведомления</Title>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="order-2 min-w-0 lg:order-1">
          <div className="no-bar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">{[["", "Все"], ["stars", "Stars"], ["nft", "NFT"], ["new", "Другие новые"], ["ending", "Скоро конец"], ["changed", "Изменения"], ["results", "Итоги"], ["danger", "Опасные"]].map(([k, l]) => <Chip key={k} on={ev === k} onClick={() => set(k)}>{l}</Chip>)}</div>
          {r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data ? <Spinner /> : !r.data.length ? <Empty title="Событий пока нет">Они появятся после очередного скана.</Empty> :
            <ul>{r.data.map((x) => <li key={x.id} className="flex gap-4 border-t border-line py-4"><Plate type={x.prize_type} size={20} className="size-11 shrink-0 rounded-xl" /><div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-x-2 text-sm text-mute">{x.is_demo && <Demo />}<span className={x.event === "danger" ? "text-bad" : "text-violet-ink"}>{x.label}</span>{x.detail && <span>{x.detail}</span>}<span>{ago(x.created_at)}</span>{x.sent > 0 && <span className="text-good">отправлено в Telegram</span>}{x.failed > 0 && <span className="text-bad">не доставлено</span>}</p><Link to={`/giveaways/${x.giveaway_id}`} className="mt-1 block font-medium hover:underline">{x.title}</Link><p className="num mt-1 text-sm text-soft">{x.prize_text ?? "Приз неизвестен"} · победителей: {x.winners_count ? n(x.winners_count) : "неизвестно"} · {x.ends_at ? `до ${dt(x.ends_at)}` : "срок неизвестен"} · {x.source}</p></div><a href={postHref(x.url)} target="_blank" rel="noopener noreferrer" aria-label="Открыть оригинал" className="grid size-11 shrink-0 place-items-center rounded-xl text-soft hover:bg-raised"><ArrowUpRight size={19} /></a></li>)}</ul>}
        </div>
        <div className="order-1 lg:order-2"><BotPanel /></div>
      </div>
    </>
  );
}
