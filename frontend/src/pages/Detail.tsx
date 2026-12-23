import { ArrowLeft, ArrowUpRight, BadgeCheck, CircleAlert, CircleCheck, CircleHelp, TriangleAlert } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, type Detail as D } from "../api";
import { Fuse, Picture } from "../components/GiveawayCard";
import { btn, Demo, Empty, Failed, FavButton, Spinner, VerdictBadge } from "../components/ui";
import { ago, changeValue, dt, FIELD, KIND, LANG, n, postHref, PRIZE, STATUS, TOPIC, usd } from "../lib";

const Unknown = () => <span className="text-mute">Неизвестно</span>;
const STATE = { ok: [CircleCheck, "text-good", "Хорошо"], warn: [CircleAlert, "text-warn", "Внимание"], bad: [TriangleAlert, "text-bad", "Плохо"], unknown: [CircleHelp, "text-mute", "Неизвестно"] } as const;
function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid gap-1 border-t border-line py-3.5 sm:grid-cols-[200px_1fr] sm:gap-6"><dt className="text-[15px] text-mute">{label}</dt><dd className="min-w-0 text-[15px]">{children ?? <Unknown />}</dd></div>;
}
const Box = ({ title, children }: { title: string; children: ReactNode }) => <section className="mt-10"><h2 className="mb-3 text-xl font-semibold tracking-tight">{title}</h2>{children}</section>;

export default function Detail() {
  const { id } = useParams(), nav = useNavigate();
  const r = useQuery({ queryKey: ["detail", id], queryFn: () => api<D>(`/giveaways/${id}`), refetchInterval: 60000 });
  if (r.error) return "status" in r.error && r.error.status === 404 ? <Empty title="Такого конкурса нет"><Link to="/giveaways" className="text-violet-ink underline">Ко всем конкурсам</Link></Empty> : <Failed error={r.error} retry={() => r.refetch()} />;
  if (!r.data) return <div className="grid h-60 place-items-center"><Spinner /></div>;
  const g = r.data, src = g.source;
  const open = <a href={postHref(g.url)} target="_blank" rel="noopener noreferrer" data-testid="original" className={btn("primary")}>Открыть оригинал <ArrowUpRight size={18} /></a>;
  return (
    <article className="mx-auto max-w-[1180px]">
      <button type="button" onClick={() => (window.history.state?.idx > 0 ? nav(-1) : nav("/giveaways"))} className="-ml-2 mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-[15px] text-soft hover:text-ink"><ArrowLeft size={18} />Назад</button>
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-soft">{g.is_demo && <Demo />}<span>{STATUS[g.status]}</span><span>{TOPIC[g.topic] ?? g.topic}</span><span>{LANG[g.language]}</span></div>
          <h1 className="mt-3 text-[28px] leading-tight font-semibold tracking-tight sm:text-4xl">{g.title}</h1>
          {g.verdict === "dangerous" || g.flags.some((f) => f.severity !== "low") ? (
            <div role="alert" className={`mt-6 rounded-2xl border p-5 ${g.verdict === "dangerous" ? "border-bad/50 bg-bad/8" : "border-warn/40 bg-warn/6"}`}>
              <p className="flex items-center gap-2 font-semibold"><TriangleAlert size={20} className={g.verdict === "dangerous" ? "text-bad" : "text-warn"} />{g.verdict === "dangerous" ? "Не участвуйте: похоже на мошенничество" : "Обратите внимание"}</p>
              <ul className="mt-3 flex flex-col gap-3">{g.flags.filter((f) => f.severity !== "low").map((f) => <li key={f.code} className="text-[15px]">{f.label}<q className="mt-1 block text-sm text-mute">{f.quote}</q></li>)}</ul>
              {g.verdict === "dangerous" && <p className="mt-4 text-sm text-soft">Никому не передавайте пароль, код из Telegram и seed-фразу. Настоящий приз не требует оплаты.</p>}
            </div>) : null}
          <Box title="Условия участия">
            {g.conditions.length ? <ol className="flex flex-col">{g.conditions.map((c, i) => <li key={i} className="flex gap-4 border-t border-line py-3 text-[15px]"><span className="num text-mute">{i + 1}</span>{c}</li>)}</ol> : <p className="text-mute">Неизвестно: условия в публикации не названы.</p>}
          </Box>
          <Box title="Подробности">
            <dl>
              <Row label="Призовой фонд">{g.prize_text && <>{g.prizes.map((p, i) => <span key={i} className="block">{p.label}</span>)}{g.prize_usd !== null && <span className="num text-mute">Оценка по курсу: {usd(g.prize_usd)}</span>}</>}</Row>
              <Row label="Тип приза">{[...new Set(g.prizes.map((p) => PRIZE[p.type].label))].join(", ") || null}</Row>
              <Row label="Победителей">{g.winners_count && n(g.winners_count)}</Row>
              <Row label="Участников">{g.participants && n(g.participants)}</Row>
              <Row label="Опубликован">{dt(g.published_at)}</Row>
              <Row label="Завершение">{g.ends_at && <>{dt(g.ends_at)}{g.ends_raw && <span className="block text-sm text-mute">В тексте: «{g.ends_raw}»</span>}</>}</Row>
              <Row label="Нужны подписки">{g.required_subs.length ? <span className="flex flex-wrap gap-x-3 gap-y-1">{g.required_subs.map((s) => (/^@\w+$/.test(s) ? <a key={s} href={`https://t.me/${s.slice(1)}`} target="_blank" rel="noopener noreferrer" className="text-violet-ink hover:underline">{s}</a> : <span key={s}>{s}</span>))}</span> : null}</Row>
              <Row label="Дополнительные действия">{g.extra_actions.join(", ") || null}</Row>
              <Row label="Выбор победителя">{g.winner_method}</Row>
              <Row label="Прошлые выплаты">{g.payout_proof && <>{g.payout_proof}<span className="mt-1 flex flex-wrap gap-x-3">{g.evidence.map((e) => <a key={e.url} href={postHref(e.url)} target="_blank" rel="noopener noreferrer" className="text-sm text-violet-ink hover:underline">{e.kind === "payout" ? "Выдача" : "Итоги"} {new Date(e.at).toLocaleDateString("ru-RU")}</a>)}</span></>}</Row>
              <Row label="Результаты">{g.results_url && <a href={postHref(g.results_url)} target="_blank" rel="noopener noreferrer" className="text-violet-ink hover:underline">Смотреть в источнике</a>}</Row>
              {g.mirrors.length > 0 && <Row label="Также опубликован"><span className="flex flex-wrap gap-x-3 gap-y-1">{g.mirrors.map((m) => <a key={m.url} href={postHref(m.url)} target="_blank" rel="noopener noreferrer" className="text-violet-ink hover:underline">{m.source.title || m.source.handle}</a>)}</span></Row>}
            </dl>
          </Box>
          <Box title="Текст публикации"><p className="max-h-[520px] overflow-y-auto border-t border-line pt-4 text-[15px] leading-relaxed whitespace-pre-line text-soft">{g.description}</p></Box>
          {g.changes.length > 0 && <Box title="История изменений"><ul>{g.changes.map((c) => <li key={c.id} className="border-t border-line py-3 text-[15px]"><span className="flex justify-between gap-4"><b className="font-medium">{FIELD[c.field] ?? c.field}</b><time className="num text-sm text-mute">{dt(c.at)}</time></span>{c.field !== "text" ? <span className="mt-1 block whitespace-pre-line text-soft"><s className="text-mute">{changeValue(c.field, c.old)}</s><br />{changeValue(c.field, c.new)}</span> : <span className="text-soft">{c.new}</span>}</li>)}</ul></Box>}
        </div>
        <aside className="row-start-1 flex flex-col gap-5 lg:sticky lg:top-8 lg:col-start-2 lg:self-start">
          <div className="overflow-hidden rounded-2xl border border-line bg-panel">
            <Picture g={g} className="aspect-[16/9] w-full" />
            <div className="flex flex-col gap-4 p-5">
              <p className={`text-2xl leading-tight font-semibold tracking-tight ${g.prize_text ? "" : "text-mute"}`}>{g.prize_text ?? "Приз неизвестен"}</p>
              <Fuse g={g} />
              <div className="flex flex-col gap-2">{open}<FavButton id={g.id} on={g.favorite} label /></div>
              <p className="text-[13px] text-mute">Участие оформляете вы сами на странице организатора.</p>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-start gap-3">
              {src.has_avatar && <img src={`/api/sources/${src.id}/avatar`} alt="" className="size-11 rounded-full bg-raised" />}
              <div className="min-w-0"><a href={src.url} target="_blank" rel="noopener noreferrer" className="block truncate font-medium hover:underline">{src.title || src.handle}</a><p className="num text-sm text-mute">{KIND[src.kind]} · {src.subscribers !== null ? `${n(src.subscribers)} подписчиков` : "подписчики: неизвестно"}</p><Link to={`/giveaways?status=all&source_id=${src.id}`} className="mt-1 inline-block py-1 text-sm text-violet-ink hover:underline">Все конкурсы источника</Link></div>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-5">
            <VerdictBadge v={g.verdict} long />
            <p className="num mt-3 flex items-baseline gap-2"><span className="text-4xl font-semibold tracking-tight">{g.score}</span><span className="text-sm text-mute">из 100 · прозрачность {g.transparency}</span></p>
            <ul className="mt-4 flex flex-col gap-3">{g.checks.map((c) => { const [I, cls, alt] = STATE[c.state]; return <li key={c.name} className="flex gap-2.5 text-sm"><I size={17} className={`mt-0.5 shrink-0 ${cls}`} aria-label={alt} /><span><span className="block">{c.name}</span><span className="text-mute">{c.note}</span></span></li>; })}</ul>
            <p className="mt-4 flex gap-2 border-t border-line pt-4 text-[13px] text-mute"><BadgeCheck size={16} className="shrink-0" />Оценка автоматическая и не гарантирует выдачу приза. Проверено {ago(g.last_checked_at)}.</p>
          </div>
        </aside>
      </div>
    </article>
  );
}
