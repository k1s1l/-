from datetime import UTC, datetime

from sqlalchemy import JSON, BigInteger, DateTime, Float, ForeignKey, Index, String, Text, TypeDecorator, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class UTCDateTime(TypeDecorator):
    """Всегда хранит и возвращает aware UTC: SQLite иначе теряет часовой пояс."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("naive datetime")
        value = value.astimezone(UTC)
        return value.replace(tzinfo=None) if dialect.name == "sqlite" else value

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


class Source(Base):
    __tablename__ = "sources"
    __table_args__ = (UniqueConstraint("kind", "handle"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), index=True)
    handle: Mapped[str] = mapped_column(String(200))  # в нижнем регистре
    title: Mapped[str] = mapped_column(String(300), default="")
    url: Mapped[str] = mapped_column(String(600), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    avatar_url: Mapped[str | None] = mapped_column(Text)
    subscribers: Mapped[int | None]
    avg_views: Mapped[int | None]
    platform_verified: Mapped[bool] = mapped_column(default=False)
    trusted: Mapped[bool] = mapped_column(default=False)  # отметка владельца приложения
    first_post_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    last_post_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    results_seen: Mapped[int] = mapped_column(default=0)
    payouts_seen: Mapped[int] = mapped_column(default=0)

    origin: Mapped[str] = mapped_column(String(20), default="seed")  # seed | discovered | user
    crawl: Mapped[bool] = mapped_column(default=True)  # сканируется сам по себе
    enabled: Mapped[bool] = mapped_column(default=True)
    interval_minutes: Mapped[int | None]  # None — автоматически
    last_scanned_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    next_scan_at: Mapped[datetime | None] = mapped_column(UTCDateTime, index=True)
    last_error: Mapped[str | None] = mapped_column(Text)
    error_count: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    giveaways: Mapped[list["Giveaway"]] = relationship(back_populates="source")


class Giveaway(Base):
    __tablename__ = "giveaways"
    __table_args__ = (Index("ix_giveaways_status_ends", "status", "ends_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"), index=True)
    url: Mapped[str] = mapped_column(String(700), unique=True)
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text)
    image_url: Mapped[str | None] = mapped_column(Text)
    language: Mapped[str] = mapped_column(String(5), default="ru")
    topic: Mapped[str] = mapped_column(String(20), default="other", index=True)

    prize_type: Mapped[str] = mapped_column(String(20), default="other", index=True)
    prize_text: Mapped[str | None] = mapped_column(String(300))  # None — неизвестно
    prize_usd: Mapped[float | None] = mapped_column(Float, index=True)  # оценка, только если считается
    winners_count: Mapped[int | None] = mapped_column(index=True)
    participants: Mapped[int | None]
    published_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
    ends_at: Mapped[datetime | None] = mapped_column(UTCDateTime, index=True)
    ends_raw: Mapped[str | None] = mapped_column(String(200))
    conditions: Mapped[list] = mapped_column(JSON, default=list)
    required_subs: Mapped[list] = mapped_column(JSON, default=list)
    extra_actions: Mapped[list] = mapped_column(JSON, default=list)
    winner_method: Mapped[str | None] = mapped_column(String(200))
    payout_proof: Mapped[str | None] = mapped_column(String(300))

    # active | ended | results | deleted | unknown (срок не указан и публикация старая)
    status: Mapped[str] = mapped_column(String(12), default="active")
    results_url: Mapped[str | None] = mapped_column(String(700))
    results_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    ended_at: Mapped[datetime | None] = mapped_column(UTCDateTime, index=True)

    # verified | insufficient | review | dangerous
    verdict: Mapped[str] = mapped_column(String(14), default="insufficient", index=True)
    score: Mapped[int] = mapped_column(default=0)
    transparency: Mapped[int] = mapped_column(default=0, index=True)
    flags: Mapped[list] = mapped_column(JSON, default=list)
    checks: Mapped[list] = mapped_column(JSON, default=list)

    text_hash: Mapped[str] = mapped_column(String(64), index=True)
    matched_query: Mapped[str | None] = mapped_column(String(200))
    is_demo: Mapped[bool] = mapped_column(default=False, index=True)
    found_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    last_checked_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    ending_notified: Mapped[bool] = mapped_column(default=False)

    source: Mapped[Source] = relationship(back_populates="giveaways", lazy="joined")
    prizes: Mapped[list["GiveawayPrize"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    mirrors: Mapped[list["GiveawayMirror"]] = relationship(cascade="all, delete-orphan")
    changes: Mapped[list["GiveawayChange"]] = relationship(
        cascade="all, delete-orphan", order_by="GiveawayChange.at.desc()"
    )


class GiveawayPrize(Base):
    """Один конкурс может разыгрывать призы разных типов."""

    __tablename__ = "giveaway_prizes"

    id: Mapped[int] = mapped_column(primary_key=True)
    giveaway_id: Mapped[int] = mapped_column(ForeignKey("giveaways.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(20), index=True)
    label: Mapped[str] = mapped_column(String(200))
    amount: Mapped[float | None] = mapped_column(Float)
    unit: Mapped[str | None] = mapped_column(String(10))


class GiveawayMirror(Base):
    """Та же публикация в другом канале: не новый конкурс, а ещё одна ссылка."""

    __tablename__ = "giveaway_mirrors"

    id: Mapped[int] = mapped_column(primary_key=True)
    giveaway_id: Mapped[int] = mapped_column(ForeignKey("giveaways.id", ondelete="CASCADE"), index=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"))
    url: Mapped[str] = mapped_column(String(700), unique=True)
    source: Mapped[Source] = relationship(lazy="joined")


class GiveawayChange(Base):
    __tablename__ = "giveaway_changes"

    id: Mapped[int] = mapped_column(primary_key=True)
    giveaway_id: Mapped[int] = mapped_column(ForeignKey("giveaways.id", ondelete="CASCADE"), index=True)
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    field: Mapped[str] = mapped_column(String(40))
    old: Mapped[str | None] = mapped_column(Text)
    new: Mapped[str | None] = mapped_column(Text)


class SearchQuery(Base):
    __tablename__ = "search_queries"

    id: Mapped[int] = mapped_column(primary_key=True)
    text: Mapped[str] = mapped_column(String(120), unique=True)
    language: Mapped[str] = mapped_column(String(5), default="ru")
    builtin: Mapped[bool] = mapped_column(default=False)
    enabled: Mapped[bool] = mapped_column(default=True)
    last_run_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    next_run_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    found_total: Mapped[int] = mapped_column(default=0)


class Favorite(Base):
    __tablename__ = "favorites"

    giveaway_id: Mapped[int] = mapped_column(ForeignKey("giveaways.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    giveaway: Mapped[Giveaway] = relationship(lazy="joined")


class Job(Base):
    """Очередь фоновых задач в самой БД: переживает перезапуск, Redis не нужен."""

    __tablename__ = "jobs"
    __table_args__ = (Index("ix_jobs_pick", "status", "priority", "run_after"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(30))
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    dedupe_key: Mapped[str] = mapped_column(String(200), index=True)
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending|running|done|failed
    priority: Mapped[int] = mapped_column(default=5)
    attempts: Mapped[int] = mapped_column(default=0)
    run_after: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    started_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    finished_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    error: Mapped[str | None] = mapped_column(Text)


class EventLog(Base):
    __tablename__ = "event_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    level: Mapped[str] = mapped_column(String(10))
    component: Mapped[str] = mapped_column(String(40))
    message: Mapped[str] = mapped_column(Text)


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (UniqueConstraint("event", "giveaway_id", "key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    event: Mapped[str] = mapped_column(String(20), index=True)
    key: Mapped[str] = mapped_column(String(60), default="")  # отличает повторные изменения
    giveaway_id: Mapped[int] = mapped_column(ForeignKey("giveaways.id", ondelete="CASCADE"), index=True)
    detail: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    giveaway: Mapped[Giveaway] = relationship(lazy="joined")
    deliveries: Mapped[list["Delivery"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


class BotChat(Base):
    __tablename__ = "bot_chats"

    chat_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    enabled: Mapped[bool] = mapped_column(default=True)
    events: Mapped[dict] = mapped_column(JSON, default=dict)  # {event: bool}
    linked_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Delivery(Base):
    __tablename__ = "deliveries"
    __table_args__ = (UniqueConstraint("notification_id", "chat_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    notification_id: Mapped[int] = mapped_column(ForeignKey("notifications.id", ondelete="CASCADE"), index=True)
    chat_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("bot_chats.chat_id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(10))  # sent | failed
    error: Mapped[str | None] = mapped_column(Text)
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class LinkCode(Base):
    """Одноразовый код привязки чата к боту. Хранится только хеш."""

    __tablename__ = "link_codes"

    code_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)


class Setting(Base):
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)


class Evidence(Base):
    """Публикации источника с итогами и выдачей призов — основа оценки репутации."""

    __tablename__ = "evidence"

    id: Mapped[int] = mapped_column(primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # results | payout
    url: Mapped[str] = mapped_column(String(700), unique=True)
    at: Mapped[datetime] = mapped_column(UTCDateTime)
