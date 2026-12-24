export type PrizeType = "stars" | "gifts" | "nft" | "ton" | "money" | "premium" | "other";
export type Verdict = "verified" | "insufficient" | "review" | "dangerous";
export type Status = "active" | "ended" | "results" | "deleted" | "unknown";
export type Kind = "telegram" | "tgcatalog" | "tiktok" | "reddit" | "youtube" | "mastodon" | "lemmy" | "gamerpower" | "rss";

export interface SourceBrief { id: number; kind: Kind; handle: string; title: string; url: string; subscribers: number | null; has_avatar: boolean }
export interface Card {
  id: number; title: string; url: string; has_image: boolean; prize_type: PrizeType;
  prizes: { type: PrizeType; label: string; amount: number | null; unit: string | null }[];
  prize_text: string | null; prize_usd: number | null; winners_count: number | null; participants: number | null;
  published_at: string; found_at: string; ends_at: string | null; ended_at: string | null; status: Status; verdict: Verdict; score: number;
  transparency: number; language: string; topic: string; is_demo: boolean; favorite: boolean; results_url: string | null; source: SourceBrief;
}
export interface Change { id: number; at: string; field: string; old: string | null; new: string | null }
export interface Detail extends Card {
  description: string; ends_raw: string | null; conditions: string[]; required_subs: string[]; extra_actions: string[]; winner_method: string | null;
  payout_proof: string | null; flags: { code: string; severity: string; label: string; quote: string }[];
  checks: { name: string; state: "ok" | "warn" | "bad" | "unknown"; note: string }[];
  results_at: string | null; updated_at: string; last_checked_at: string; matched_query: string | null; changes: Change[];
  mirrors: { url: string; source: SourceBrief }[]; evidence: { kind: string; url: string; at: string }[];
}
export interface Page<T> { items: T[]; total: number; page: number; pages: number }
export interface Ready extends Card { conditions: string[]; steps: { text: string; url: string | null }[] }
export interface Count { key: string; count: number }
export interface Stats {
  total: number; active: number; ended: number; results: number; stars: number; nft: number; stars_active: number; nft_active: number; new_24h: number;
  ending_soon: number; dangerous: number; verified_sources: number; sources_total: number; sources_scanned: number;
  per_day: { date: string; published: number; ended: number }[]; by_type: Count[]; by_topic: Count[]; by_kind: Count[]; by_verdict: Count[];
  top_sources: { id: number; title: string; kind: Kind; count: number }[];
}
export interface ScanStatus { pending: number; running: number; now: string[]; done: number; found: number; last_scan_at: string | null; latest_id: number; worker_alive: boolean }
export interface Query { id: number; text: string; language: string; builtin: boolean; enabled: boolean; last_run_at: string | null; next_run_at: string | null; found_total: number }
export interface Source extends SourceBrief {
  origin: string; crawl: boolean; enabled: boolean; trusted: boolean; platform_verified: boolean; interval_minutes: number | null; min_interval: number;
  last_scanned_at: string | null; next_scan_at: string | null; last_error: string | null; error_count: number; giveaways: number;
}
export interface KindInfo { kind: Kind; label: string; note: string; configured: boolean; needs: string[]; default_minutes: number; sources: number; errors: number; last_scanned_at: string | null; giveaways: number }
export interface Note {
  id: number; event: string; label: string; created_at: string; giveaway_id: number; title: string; detail: string | null; prize_type: PrizeType; prize_text: string | null;
  winners_count: number | null; ends_at: string | null; source: string; url: string; is_demo: boolean; sent: number; failed: number;
}
export interface Bot {
  configured: boolean; alive: boolean; username: string; emulator: boolean; events: Record<string, string>; sent_24h: number;
  chats: { chat_id: string; enabled: boolean; events: Record<string, boolean>; linked_at: string }[];
}
export interface ChangeRow extends Change { giveaway_id: number; title: string; source_title: string; is_demo: boolean }

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0, "Сервер недоступен. Проверьте, что он запущен");
  }
  if (r.status === 401 && !path.startsWith("/auth")) window.dispatchEvent(new Event("gh:unauthorized"));
  if (!r.ok) {
    const d = await r.json().catch(() => null);
    throw new ApiError(r.status, typeof d?.detail === "string" ? d.detail : r.status === 422 ? "Проверьте введённые данные" : `Ошибка ${r.status}`);
  }
  return r.status === 204 ? (undefined as T) : r.json();
}
