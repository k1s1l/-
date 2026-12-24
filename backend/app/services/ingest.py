"""Приём публикаций: новый конкурс, обновление, дубликат или итоги."""
import logging
import re
import threading
from datetime import UTC, datetime, timedelta
from functools import lru_cache

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..analysis import analyze as A
from ..analysis import risk
from ..analysis.text import shingles, similarity
from ..models import Evidence, Giveaway, GiveawayChange, GiveawayMirror, GiveawayPrize, Notification, Source, utcnow
from .rates import estimate_usd, get_rates

log = logging.getLogger("hunter.ingest")
INGEST_LOCK = threading.RLock()  # пишет в базу один воркер за раз: нет гонок дубликатов
MAX_AGE = timedelta(days=60)
STALE_AFTER = timedelta(days=21)


def get_source(s: Session, kind: str, handle: str, *, origin: str = "discovered", crawl: bool = True, title: str = "", url: str = "") -> tuple[Source, bool]:
    handle = handle.lower()[:200]
    src = s.scalar(select(Source).where(Source.kind == kind, Source.handle == handle))
    if src:
        return src, False
    src = Source(kind=kind, handle=handle, title=title[:300] or handle, url=url, origin=origin, crawl=crawl, next_scan_at=utcnow() if crawl else None)
    s.add(src)
    s.flush()
    return src, True


def _norm_url(url: str) -> str:
    m = re.fullmatch(r"https?://(?:www\.)?(?:t|telegram)\.me/(?:s/)?(\w+)/(\d+)(?:\?.*)?", url)
    return f"https://t.me/{m[1].lower()}/{m[2]}" if m else url[:700]


def facts(s: Session, src: Source) -> risk.SourceFacts:
    n = s.scalar(select(func.count()).select_from(Giveaway).where(Giveaway.source_id == src.id)) or 0
    return risk.SourceFacts(src.kind, src.subscribers, src.avg_views, src.first_post_at, src.platform_verified, src.trusted, src.results_seen, src.payouts_seen, n)


def reassess(s: Session, g: Giveaway, sf: risk.SourceFacts | None = None) -> None:
    base = [f for f in g.flags if f["code"] != "unreal_prize"]
    a = risk.assess(flags=base, transp=g.transparency, prize_text=g.prize_text, prize_usd=g.prize_usd, src=sf or facts(s, g.source))
    g.verdict, g.score, g.checks, g.payout_proof, g.flags = a.verdict, a.score, a.checks, a.payout_proof, a.flags


def compute_status(g: Giveaway, now: datetime | None = None) -> str:
    now = now or utcnow()
    if g.status in ("results", "deleted"):
        return g.status
    if g.ends_at:
        return "ended" if g.ends_at <= now else "active"
    if g.status == "ended":
        return "ended"
    return "unknown" if now - g.published_at > STALE_AFTER else "active"


def notify(s: Session, g: Giveaway, event: str, detail: str | None = None, key: str = "") -> None:
    exists = s.scalar(select(Notification.id).where(Notification.event == event, Notification.giveaway_id == g.id, Notification.key == key))
    if not exists:
        s.add(Notification(event=event, giveaway_id=g.id, detail=detail, key=key))


def change(s: Session, g: Giveaway, field: str, old, new) -> None:
    s.add(GiveawayChange(giveaway_id=g.id, field=field, old=None if old is None else str(old), new=None if new is None else str(new)))
    g.updated_at = utcnow()


def set_status(s: Session, g: Giveaway, status: str, *, at: datetime | None = None, url: str | None = None) -> None:
    if status == g.status:
        return
    change(s, g, "status", g.status, status)
    g.status = status
    if status in ("ended", "results", "deleted") and not g.ended_at:
        g.ended_at = min(g.ends_at, utcnow()) if g.ends_at else at or utcnow()
    if status == "results":
        g.results_url, g.results_at = url or g.url, at or utcnow()
        if g.results_at > utcnow() - timedelta(days=2):  # при первом чтении канала старые итоги — не новость
            notify(s, g, "results")


@lru_cache(maxsize=4000)
def _sh(text_hash: str, text: str) -> frozenset[str]:
    return frozenset(shingles(text))


def find_duplicate(s: Session, a: A.Analysis, post: A.RawPost) -> Giveaway | None:
    lo, hi = post.published_at - timedelta(days=3), post.published_at + timedelta(days=3)
    near = select(Giveaway).where(Giveaway.published_at.between(lo, hi), Giveaway.is_demo.is_(False)).order_by(Giveaway.published_at)
    if len(a.description) > 40 and (g := s.scalars(near.where(Giveaway.text_hash == a.text_hash).limit(1)).first()):
        return g
    if not a.ends_at or not a.prize_text:
        return None
    mine = _sh(a.text_hash, a.description)
    same_end = near.where(Giveaway.ends_at.between(a.ends_at - timedelta(minutes=30), a.ends_at + timedelta(minutes=30)))
    for g in s.scalars(same_end.limit(200)):
        if g.prize_text != a.prize_text:  # шаблон тот же, приз другой — это разные розыгрыши
            continue
        sim = similarity(mine, _sh(g.text_hash, g.description))
        if sim >= 0.8 or (sim >= 0.55 and g.source_id is not None and set(g.required_subs) == set(a.required_subs)):
            return g
    return None


def _apply(s: Session, g: Giveaway, a: A.Analysis, post: A.RawPost) -> None:
    g.title, g.description, g.language, g.topic = a.title, a.description, a.language, a.topic
    g.prize_type, g.prize_text, g.winners_count, g.participants = a.prize_type, a.prize_text, a.winners_count, a.participants
    g.ends_at, g.ends_raw = a.ends_at, a.ends_raw
    g.conditions, g.required_subs, g.extra_actions, g.winner_method = a.conditions, a.required_subs, a.extra_actions, a.winner_method
    g.flags, g.transparency, g.text_hash = a.flags, a.transparency, a.text_hash
    g.prize_usd = estimate_usd(a.prizes, get_rates(s))
    g.image_url = post.image_url or g.image_url
    g.prizes = [GiveawayPrize(type=p.type, label=p.label[:200], amount=p.amount, unit=p.unit) for p in a.prizes]


def _update(s: Session, g: Giveaway, a: A.Analysis, post: A.RawPost) -> None:
    g.last_checked_at = utcnow()
    if post.image_url:
        g.image_url = post.image_url  # у ссылок Telegram ограниченный срок жизни
    if a.participants:
        g.participants = a.participants
    if a.text_hash != g.text_hash:
        if a.ends_relative and g.ends_at:  # таймер «осталось…» пересчитан, а не изменён срок
            a.ends_at, a.ends_raw = g.ends_at, g.ends_raw
        diffs = []
        for name, old, new in (
            ("prize", g.prize_text, a.prize_text), ("winners", g.winners_count, a.winners_count),
            ("conditions", "\n".join(g.conditions) or None, "\n".join(a.conditions) or None),
        ):
            if old != new:
                diffs.append((name, old, new))
        moved = (g.ends_at is None) != (a.ends_at is None) or (g.ends_at and a.ends_at and abs(g.ends_at - a.ends_at) > timedelta(minutes=5))
        if moved:
            diffs.append(("ends_at", g.ends_at and g.ends_at.isoformat(), a.ends_at and a.ends_at.isoformat()))
        if not diffs:
            diffs.append(("text", None, "Изменён текст публикации"))
        for d in diffs:
            change(s, g, *d)
        was = g.verdict
        _apply(s, g, a, post)
        if g.status == "ended" and g.ends_at and g.ends_at > utcnow():
            set_status(s, g, "active")  # срок продлили
            g.ended_at, g.ending_notified = None, False
        important = [d for d in diffs if d[0] != "text"]
        if important and g.status == "active":
            notify(s, g, "changed", ", ".join(d[0] for d in important), key=a.text_hash[:16])
        reassess(s, g)
        if g.verdict == "dangerous" != was:
            notify(s, g, "danger")
    elif (g.prize_text, g.winners_count, g.conditions, g.required_subs, g.extra_actions) != (a.prize_text, a.winners_count, a.conditions, a.required_subs, a.extra_actions) or (
        not a.ends_relative and g.ends_at != a.ends_at
    ):
        # Текст прежний, но разбор стал точнее: исправляем запись без «изменений» и уведомлений.
        if a.ends_relative and g.ends_at:
            a.ends_at, a.ends_raw = g.ends_at, g.ends_raw
        _apply(s, g, a, post)
        reassess(s, g)
    if a.finished:
        set_status(s, g, "results", url=g.url)
    else:
        set_status(s, g, compute_status(g))


def _attach_results(s: Session, src: Source, post: A.RawPost) -> None:
    g = None
    if post.reply_to:
        g = s.scalar(select(Giveaway).where(Giveaway.url == _norm_url(post.reply_to)))
    if g is None:
        # без явного ответа привязываем, только если кандидат ровно один
        c = s.scalars(select(Giveaway).where(
            Giveaway.source_id == src.id, Giveaway.status == "ended", Giveaway.published_at < post.published_at,
            Giveaway.ends_at.between(post.published_at - timedelta(days=2), post.published_at + timedelta(hours=1)))).all()
        g = c[0] if len(c) == 1 else None
    if g and g.status != "results":
        set_status(s, g, "results", at=post.published_at, url=post.url)


def ingest(s: Session, post: A.RawPost, src: Source | None = None, matched_query: str | None = None) -> str:
    """new | updated | duplicate | results | skip"""
    url = _norm_url(post.url)
    g = s.scalar(select(Giveaway).where(Giveaway.url == url))
    a = A.analyze(post, source_hint=f"{src.title} {src.description[:200]}" if src else "")
    if g is None and (a is None or (a.kind == "giveaway" and post.published_at < utcnow() - MAX_AGE and not (a.ends_at and a.ends_at > utcnow()))):
        return "skip"
    if src is None:
        src, _ = get_source(s, post.kind, post.handle, crawl=False, title=post.author or "", url=_author_url(post))
    if a and a.kind in ("results", "payout"):
        if not s.scalar(select(Evidence.id).where(Evidence.url == url)):
            s.add(Evidence(source_id=src.id, kind=a.kind, url=url, at=post.published_at))
            if a.kind == "results":
                src.results_seen += 1
            else:
                src.payouts_seen += 1
        if g:  # организатор заменил текст конкурса итогами
            g.last_checked_at = utcnow()
            if a.kind == "results":
                set_status(s, g, "results", url=url)
        elif a.kind == "results":
            _attach_results(s, src, post)
        s.flush()
        return "results"
    if g:
        if a:
            _update(s, g, a, post)
        else:
            g.last_checked_at = utcnow()
            set_status(s, g, compute_status(g))
        s.flush()
        return "updated"

    if s.scalar(select(GiveawayMirror.id).where(GiveawayMirror.url == url)):
        return "duplicate"
    if dup := find_duplicate(s, a, post):
        s.add(GiveawayMirror(giveaway_id=dup.id, source_id=src.id, url=url))
        s.flush()
        return "duplicate"

    now = utcnow()
    g = Giveaway(source_id=src.id, url=url, published_at=post.published_at, status="active", matched_query=matched_query, title="", description="", text_hash="")
    with s.no_autoflush:
        _apply(s, g, a, post)
    g.status = "results" if a.finished else compute_status(g, now)
    if g.status == "results":
        g.results_url, g.results_at = url, now
    if g.status in ("ended", "results"):
        g.ended_at = min(g.ends_at, now) if g.ends_at else now
    s.add(g)
    s.flush()
    reassess(s, g)
    if g.status == "active":
        types = {p.type for p in g.prizes}
        if g.verdict == "dangerous":
            notify(s, g, "danger")
        else:
            notify(s, g, "stars" if "stars" in types else "nft" if "nft" in types else "new")
    s.flush()
    return "new"


def _author_url(post: A.RawPost) -> str:
    h = post.handle
    return {
        "telegram": f"https://t.me/{h}", "tiktok": f"https://www.tiktok.com/@{h}", "reddit": f"https://www.reddit.com/r/{h}/",
        "lemmy": f"https://lemmy.world/c/{h}", "gamerpower": "https://www.gamerpower.com/", "rss": f"https://{h}/",
        "mastodon": f"https://mastodon.social/@{h}", "youtube": "https://www.youtube.com/channel/" + h,
    }.get(post.kind, post.url)


def expire(s: Session, now: datetime | None = None) -> int:
    now = now or datetime.now(UTC)
    n = 0
    for g in s.scalars(select(Giveaway).where(Giveaway.status == "active", (Giveaway.ends_at <= now) | (Giveaway.ends_at.is_(None) & (Giveaway.published_at < now - STALE_AFTER)))):
        set_status(s, g, compute_status(g, now))
        n += 1
    soon = select(Giveaway).where(Giveaway.status == "active", Giveaway.ending_notified.is_(False), Giveaway.ends_at.between(now, now + timedelta(hours=3)))
    for g in s.scalars(soon):
        g.ending_notified = True
        if g.published_at < now - timedelta(hours=3):  # быстрые розыгрыши уже пришли как новые
            notify(s, g, "ending")
    return n
