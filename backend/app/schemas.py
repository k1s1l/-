from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PrizeType = Literal["stars", "gifts", "nft", "ton", "money", "premium", "other"]
Verdict = Literal["verified", "insufficient", "review", "dangerous"]
Status = Literal["active", "ended", "results", "deleted", "unknown"]
Kind = Literal["telegram", "tiktok", "reddit", "youtube", "mastodon", "lemmy", "gamerpower", "rss"]
Sort = Literal["newest", "ending", "prize", "winners", "transparency"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class SourceBrief(ORM):
    id: int
    kind: str
    handle: str
    title: str
    url: str
    subscribers: int | None
    has_avatar: bool = False


class PrizeOut(ORM):
    type: str
    label: str
    amount: float | None
    unit: str | None


class Card(ORM):
    id: int
    title: str
    url: str
    has_image: bool
    prize_type: str
    prizes: list[PrizeOut]
    prize_text: str | None
    prize_usd: float | None
    winners_count: int | None
    participants: int | None
    published_at: datetime
    found_at: datetime
    ends_at: datetime | None
    ended_at: datetime | None
    status: str
    verdict: str
    score: int
    transparency: int
    language: str
    topic: str
    is_demo: bool
    favorite: bool = False
    results_url: str | None
    source: SourceBrief


class ChangeOut(ORM):
    id: int
    at: datetime
    field: str
    old: str | None
    new: str | None


class MirrorOut(ORM):
    url: str
    source: SourceBrief


class EvidenceOut(ORM):
    kind: str
    url: str
    at: datetime


class Detail(Card):
    description: str
    ends_raw: str | None
    conditions: list[str]
    required_subs: list[str]
    extra_actions: list[str]
    winner_method: str | None
    payout_proof: str | None
    flags: list[dict]
    checks: list[dict]
    results_at: datetime | None
    updated_at: datetime
    last_checked_at: datetime
    matched_query: str | None
    changes: list[ChangeOut]
    mirrors: list[MirrorOut]
    evidence: list[EvidenceOut] = []


class StepOut(BaseModel):
    text: str
    url: str | None


class ReadyCard(Card):
    conditions: list[str]
    steps: list[StepOut]


class ReadyPage(BaseModel):
    items: list[ReadyCard]
    total: int
    page: int
    pages: int


class Page(BaseModel):
    items: list[Card]
    total: int
    page: int
    pages: int


class QueryIn(BaseModel):
    text: str = Field(min_length=3, max_length=120)
    language: Literal["ru", "uk", "en"] = "ru"

    @field_validator("text")
    @classmethod
    def _clean(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 3 or any(ord(c) < 32 for c in v):
            raise ValueError("Слишком короткий запрос")
        return v


class QueryPatch(BaseModel):
    enabled: bool


class QueryOut(ORM):
    id: int
    text: str
    language: str
    builtin: bool
    enabled: bool
    last_run_at: datetime | None
    next_run_at: datetime | None
    found_total: int


class SourceIn(BaseModel):
    kind: Literal["telegram", "reddit", "mastodon"]
    handle: str = Field(min_length=2, max_length=120)


class SourcePatch(BaseModel):
    enabled: bool | None = None
    trusted: bool | None = None
    interval_minutes: int | None = Field(None, ge=0, le=10080)  # 0 — вернуть автоматический режим


class SourceOut(SourceBrief):
    description: str
    origin: str
    crawl: bool
    enabled: bool
    trusted: bool
    platform_verified: bool
    interval_minutes: int | None
    min_interval: int
    avg_views: int | None
    first_post_at: datetime | None
    last_scanned_at: datetime | None
    next_scan_at: datetime | None
    last_error: str | None
    error_count: int
    results_seen: int
    payouts_seen: int
    giveaways: int


class LoginIn(BaseModel):
    token: str = Field(min_length=1, max_length=200)


class BotPrefs(BaseModel):
    new: bool
    stars: bool
    nft: bool
    ending: bool
    changed: bool
    results: bool
    danger: bool
    favorites_only: bool


class ChatPatch(BaseModel):
    enabled: bool
    events: BotPrefs
