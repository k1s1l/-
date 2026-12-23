import { CircleHelp, Coins, Crown, Gem, Gift, type LucideIcon, Package, ShieldAlert, ShieldCheck, ShieldQuestionMark, Star, Wallet } from "lucide-react";
import type { Kind, PrizeType, Status, Verdict } from "./api";

export const PRIZE: Record<PrizeType, { label: string; icon: LucideIcon; tint: string }> = {
  stars: { label: "Telegram Stars", icon: Star, tint: "#f5b83d" },
  gifts: { label: "Telegram Gifts", icon: Gift, tint: "#ff8fb0" },
  nft: { label: "NFT", icon: Gem, tint: "#8f7bff" },
  ton: { label: "TON", icon: Wallet, tint: "#5aa2ff" },
  money: { label: "Деньги", icon: Coins, tint: "#3ecf80" },
  premium: { label: "Premium", icon: Crown, tint: "#c58bff" },
  other: { label: "Другие призы", icon: Package, tint: "#a5a3b5" },
};
export const VERDICT: Record<Verdict, { label: string; short: string; icon: LucideIcon; cls: string }> = {
  verified: { label: "Проверенный источник", short: "Проверенный", icon: ShieldCheck, cls: "text-good" },
  review: { label: "Требуется дополнительная проверка", short: "Нужна проверка", icon: ShieldQuestionMark, cls: "text-warn" },
  insufficient: { label: "Недостаточно информации", short: "Мало данных", icon: CircleHelp, cls: "text-soft" },
  dangerous: { label: "Потенциально опасный конкурс", short: "Опасный", icon: ShieldAlert, cls: "text-bad" },
};
export const STATUS: Record<Status, string> = { active: "Идёт", ended: "Завершён", results: "Итоги объявлены", deleted: "Публикация удалена", unknown: "Срок неизвестен" };
export const KIND: Record<Kind, string> = {
  telegram: "Telegram", tgcatalog: "Каталоги Telegram", tiktok: "TikTok", reddit: "Reddit", youtube: "YouTube", mastodon: "Mastodon", lemmy: "Lemmy", gamerpower: "GamerPower", rss: "Сайты",
};
export const TOPIC: Record<string, string> = {
  crypto: "Криптовалюты", games: "Игры", it: "IT", business: "Бизнес", sport: "Спорт", shop: "Магазины", fun: "Развлечения", blogger: "Блогеры", telegram: "Telegram", other: "Другое",
};
export const LANG: Record<string, string> = { ru: "Русский", uk: "Украинский", en: "Английский" };
export const FIELD: Record<string, string> = { prize: "Приз", winners: "Победителей", conditions: "Условия", ends_at: "Срок", status: "Статус", text: "Текст" };

const nf = new Intl.NumberFormat("ru-RU");
export const n = (v: number) => nf.format(v);
export const compact = (v: number) => (v < 10000 ? nf.format(v) : new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(v));
export const usd = (v: number) => `≈ $${v >= 10 ? nf.format(Math.round(v)) : v.toFixed(2)}`;
export function plural(v: number, one: string, few: string, many: string) {
  const a = v % 10, b = v % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}
const full = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const short = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });
export const dt = (s: string | null) => (s ? full.format(new Date(s)) : "Неизвестно");
export const day = (s: string) => short.format(new Date(s)).replace(".", "");

export function span(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d >= 2 ? `${d} ${plural(d, "день", "дня", "дней")}` : h >= 1 ? `${h} ч${h < 12 && m % 60 ? ` ${m % 60} мин` : ""}` : `${m} мин`;
}
export const ago = (s: string | null) => {
  if (!s) return "ещё не было";
  const ms = Date.now() - +new Date(s);
  return ms < 60000 ? "только что" : `${span(ms)} назад`;
};

export type OpenMode = "web" | "app";
export const openMode = (): OpenMode => (localStorage.getItem("gh:open") === "app" ? "app" : "web");
/** Ссылка на публикацию. В режиме «app» Telegram открывается со своей собственной сессией — мы её не видим. */
export function postHref(url: string): string {
  const m = /^https:\/\/t\.me\/(\w+)\/(\d+)$/.exec(url);
  return m && openMode() === "app" ? `tg://resolve?domain=${m[1]}&post=${m[2]}` : url;
}
export function changeValue(field: string, v: string | null): string {
  if (v === null) return "Неизвестно";
  if (field === "ends_at") return dt(v);
  if (field === "status") return STATUS[v as Status] ?? v;
  return v;
}
