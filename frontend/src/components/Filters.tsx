import { Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PrizeType, Verdict } from "../api";
import { KIND, LANG, PRIZE, STATUS, TOPIC, VERDICT } from "../lib";
import { Button, Chip, Sheet } from "./ui";

const SORT = { newest: "Самые новые", ending: "Скоро заканчиваются", prize: "Самый большой фонд", winners: "Больше победителей", transparency: "Самые прозрачные условия" };
const ENDS = [["24", "За 24 часа"], ["72", "За 3 дня"], ["168", "За неделю"], ["720", "За месяц"], ["none", "Срок неизвестен"]];
const WINNERS = [["1-1", "Один"], ["2-5", "2–5"], ["6-20", "6–20"], ["21-", "Больше 20"]];
const FUND = [["-10", "До $10"], ["10-100", "$10–100"], ["100-1000", "$100–1000"], ["1000-", "Больше $1000"]];
const STATES = [["active", "Идут сейчас"], ["ended", STATUS.ended], ["results", STATUS.results], ["unknown", STATUS.unknown], ["deleted", STATUS.deleted]];
const MULTI = ["prize", "source", "verdict", "topic", "language"];

/** Параметры адресной строки → запрос к API. Адресом с фильтрами можно поделиться. */
export function toApi(sp: URLSearchParams, fixed: Record<string, string> = {}): string {
  const o = new URLSearchParams();
  for (const k of [...MULTI]) for (const v of sp.getAll(k)) o.append(k, v);
  const st = sp.getAll("status");
  if (!("status" in fixed)) for (const v of st.length ? st.filter((s) => s !== "all") : ["active"]) o.append("status", v);
  const q = sp.get("q"), e = sp.get("ends"), w = sp.get("winners"), f = sp.get("fund");
  if (q) o.set("q", q);
  if (sp.get("source_id")) o.set("source_id", sp.get("source_id")!);
  if (e === "none") o.set("ends_known", "false"); else if (e) o.set("ends_within_hours", e);
  if (w) { const [a, b] = w.split("-"); if (a) o.set("winners_min", a); if (b) o.set("winners_max", b); }
  if (f) { const [a, b] = f.split("-"); if (a) o.set("prize_min", a); if (b) o.set("prize_max", b); }
  o.set("sort", sp.get("sort") ?? "newest");
  o.set("page", sp.get("page") ?? "1");
  for (const [k, v] of Object.entries(fixed)) if (v) o.set(k, v);
  return o.toString();
}

export function Filters({ lockPrize, total }: { lockPrize?: boolean; total?: number }) {
  const [sp, set] = useSearchParams(), [open, setOpen] = useState(false), [q, setQ] = useState(sp.get("q") ?? "");
  const edit = (fn: (p: URLSearchParams) => void) => set((p) => { const nx = new URLSearchParams(p); fn(nx); nx.delete("page"); return nx; }, { replace: true });
  const toggle = (k: string, v: string) => edit((p) => { const all = p.getAll(k); p.delete(k); (all.includes(v) ? all.filter((x) => x !== v) : [...all, v]).forEach((x) => p.append(k, x)); });
  const one = (k: string, v: string) => edit((p) => (p.get(k) === v ? p.delete(k) : p.set(k, v)));
  useEffect(() => { if (q === (sp.get("q") ?? "")) return; const t = setTimeout(() => edit((p) => (q.trim() ? p.set("q", q.trim()) : p.delete("q"))), 350); return () => clearTimeout(t); }, [q]); // eslint-disable-line
  const urlQ = sp.get("q") ?? "";
  useEffect(() => { if (urlQ !== q.trim()) setQ(urlQ); }, [urlQ]); // eslint-disable-line

  const st = sp.getAll("status"), chips: [string, string, string][] = [];
  const name: Record<string, (v: string) => string> = { prize: (v) => PRIZE[v as PrizeType]?.label, source: (v) => KIND[v as keyof typeof KIND], verdict: (v) => VERDICT[v as Verdict]?.label, topic: (v) => TOPIC[v], language: (v) => LANG[v] };
  for (const k of MULTI) if (k !== "prize") for (const v of sp.getAll(k)) chips.push([k, v, name[k](v) ?? v]);
  for (const [k, opts] of [["ends", ENDS], ["winners", WINNERS], ["fund", FUND]] as const) { const v = sp.get(k); if (v) chips.push([k, v, `${{ ends: "Окончание", winners: "Победителей", fund: "Фонд" }[k]}: ${(opts.find((x) => x[0] === v)?.[1] ?? v).toLowerCase()}`]); }
  for (const v of st) chips.push(["status", v, v === "all" ? "Любой статус" : STATES.find((x) => x[0] === v)?.[1] ?? v]);
  if (sp.get("source_id")) chips.push(["source_id", sp.get("source_id")!, "Один источник"]);
  const reset = () => { setQ(""); set((p) => { const nx = new URLSearchParams(); if (p.get("sort")) nx.set("sort", p.get("sort")!); return nx; }, { replace: true }); };

  const group = (title: string, k: string, opts: string[][], multi: boolean) => (
    <fieldset className="border-b border-line py-5 last:border-0"><legend className="float-left mb-3 w-full font-medium">{title}</legend>
      <div className="clear-both flex flex-wrap gap-2">{opts.map(([v, l]) => <Chip key={v} on={multi ? sp.getAll(k).includes(v) || (k === "status" && v === "active" && !st.length) : sp.get(k) === v} onClick={() => (multi ? toggle(k, v) : one(k, v))}>{l}</Chip>)}</div></fieldset>
  );
  return (
    <div className="mb-6 flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <label className="flex min-h-11 min-w-0 flex-[1_1_100%] sm:flex-[1_1_220px] items-center gap-2.5 rounded-xl border border-line bg-panel px-3.5 focus-within:border-violet">
          <Search size={18} className="shrink-0 text-mute" aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={120} placeholder="Приз, канал, слово из условий" aria-label="Поиск по конкурсам" className="w-full min-w-0 bg-transparent outline-none placeholder:text-mute" />
        </label>
        <select aria-label="Сортировка" value={sp.get("sort") ?? "newest"} onChange={(e) => edit((p) => (e.target.value === "newest" ? p.delete("sort") : p.set("sort", e.target.value)))} className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-panel px-3 sm:flex-none">{Object.entries(SORT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <Button onClick={() => setOpen(true)} data-testid="filters" className="shrink-0"><SlidersHorizontal size={18} />Фильтры{chips.length > 0 && <span className="num grid size-5 place-items-center rounded-full bg-violet text-xs font-semibold text-black">{chips.length}</span>}</Button>
      </div>
      {!lockPrize && <div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">{Object.entries(PRIZE).map(([k, { label, icon: I, tint }]) => <Chip key={k} on={sp.getAll("prize").includes(k)} onClick={() => toggle("prize", k)}><I size={16} style={{ color: tint }} aria-hidden />{label}</Chip>)}</div>}
      {chips.length > 0 && <div className="flex flex-wrap items-center gap-2">{chips.map(([k, v, l]) => <button key={k + v} type="button" onClick={() => toggle(k, v)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-raised px-3 text-sm text-soft hover:text-ink">{l}<X size={14} aria-label="Убрать фильтр" /></button>)}<button type="button" onClick={reset} className="min-h-9 px-2 text-sm text-violet-ink hover:underline">Сбросить всё</button></div>}
      <Sheet open={open} onClose={() => setOpen(false)} title="Фильтры" footer={<div className="flex gap-2"><Button onClick={reset} className="flex-1">Сбросить</Button><Button kind="primary" onClick={() => setOpen(false)} className="flex-1">Показать{total !== undefined && ` ${total}`}</Button></div>}>
        {group("Статус", "status", STATES, true)}
        <div className="border-b border-line pb-5"><Chip on={st.includes("all")} onClick={() => edit((p) => { const on = p.getAll("status").includes("all"); p.delete("status"); if (!on) p.set("status", "all"); })}>Показать все статусы</Chip></div>
        {group("Дата окончания", "ends", ENDS, false)}
        {group("Проверка", "verdict", Object.entries(VERDICT).map(([k, v]) => [k, v.label]), true)}
        {group("Число победителей", "winners", WINNERS, false)}
        {group("Призовой фонд, оценка", "fund", FUND, false)}
        {group("Источник", "source", Object.entries(KIND).filter(([k]) => k !== "tgcatalog"), true)}
        {group("Тематика", "topic", Object.entries(TOPIC), true)}
        {group("Язык", "language", Object.entries(LANG), true)}
      </Sheet>
    </div>
  );
}
