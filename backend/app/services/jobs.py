"""Очередь фоновых задач и планировщик."""
import logging
import re
import threading
from datetime import timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import and_, delete, func, or_, select, update

from ..config import get_settings
from ..db import session_scope
from ..models import EventLog, Favorite, Giveaway, Job, SearchQuery, Source, utcnow
from ..sources import feeds, telegram
from ..sources.http import RateLimited, SourceError, SourceGone
from . import ingest as I
from . import rates

log = logging.getLogger("hunter.jobs")
MAX_ATTEMPTS = 3
MAX_DISCOVERED = 1500
CONTEST_WORD = {"ru": "розыгрыш", "uk": "розіграш", "en": "giveaway"}
QUERY_CHANNELS = 25  # сколько самых активных каналов проверяет один поисковый запрос


def enqueue(s, kind: str, payload: dict | None = None, *, key: str = "", priority: int = 5, delay: int = 0) -> bool:
    key = key or kind
    if s.scalar(select(Job.id).where(Job.dedupe_key == key, Job.status.in_(("pending", "running"))).limit(1)):
        return False
    s.add(Job(kind=kind, payload=payload or {}, dedupe_key=key, priority=priority, run_after=utcnow() + timedelta(seconds=delay)))
    s.flush()
    return True


def record(level: str, component: str, message: str) -> None:
    with session_scope() as s:
        s.add(EventLog(level=level, component=component, message=message[:2000]))


# --- частота -----------------------------------------------------------------------------------

def interval_for(s, src: Source) -> int:
    ft = feeds.FEEDS[src.kind]
    if src.interval_minutes:
        return max(src.interval_minutes, ft.min_minutes)
    if src.kind != "telegram":
        return ft.default_minutes
    last = s.scalar(select(func.max(Giveaway.published_at)).where(Giveaway.source_id == src.id))
    age = utcnow() - last if last else None
    if age is None:
        return 1440 if src.origin == "discovered" else 360
    return ft.default_minutes if age < timedelta(days=7) else 240 if age < timedelta(days=30) else 1440


# --- обработчики ---------------------------------------------------------------------------------

def _discover(s, handles: set[str]) -> int:
    total = s.scalar(select(func.count()).select_from(Source).where(Source.kind == "telegram", Source.origin == "discovered")) or 0
    n = 0
    for h in sorted(handles):
        if total + n >= MAX_DISCOVERED:
            break
        n += I.get_source(s, "telegram", h, url=f"https://t.me/{h}")[1]
    return n


def _ingest_many(posts, src_id: int | None, query: str | None = None, depth: bool = True) -> dict:
    stat: dict[str, int] = {}
    found: set[str] = set()
    tiktoks: set[str] = set()
    for p in sorted(posts, key=lambda p: p.published_at):
        try:
            with I.INGEST_LOCK, session_scope() as s:
                res = I.ingest(s, p, s.get(Source, src_id) if src_id else None, query)
        except Exception as e:  # одна кривая публикация не должна срывать весь скан
            log.exception("Публикация %s", p.url)
            record("error", "ingest", f"{p.url}: {type(e).__name__}: {e}")
            res = "error"
        stat[res] = stat.get(res, 0) + 1
        if res in ("new", "duplicate"):
            if p.kind == "telegram" and depth:
                found |= telegram.related_channels(p)
            if p.kind != "tiktok":
                tiktoks |= {m[0] for _, u in p.links if (m := feeds.TIKTOK_URL.match(u))}
    if found:
        with I.INGEST_LOCK, session_scope() as s:
            stat["channels"] = _discover(s, found)
    for u in list(tiktoks)[:5]:
        try:
            if post := feeds.tiktok_video(u):
                r = _ingest_many([post], None, query)
                stat["new"] = stat.get("new", 0) + r.get("new", 0)
        except SourceError as e:
            log.info("TikTok %s: %s", u, e)
    return stat


def scan_source(source_id: int) -> None:
    with session_scope() as s:
        src = s.get(Source, source_id)
        if not src or not src.enabled:
            return
        kind, handle, first = src.kind, src.handle, src.last_scanned_at is None
        lang_hint = src.description + src.title
        need_age = kind == "telegram" and src.first_post_at is None
    if not feeds.is_configured(kind):
        return
    info = None
    try:
        if kind == "telegram":
            info = telegram.fetch_channel(handle)
            posts = list(info.posts)
            if first and posts:
                uk = bool(re.search(r"[іїєґ]", lang_hint + info.title + info.description))
                cyr = bool(re.search(r"[а-яё]", " ".join(p.text for p in posts).lower()))
                word = CONTEST_WORD["uk" if uk else "ru" if cyr else "en"]
                posts += telegram.fetch_channel(handle, query=word).posts
        elif kind == "tgcatalog":
            return
        else:
            posts = feeds.FEEDS[kind].fetch(handle)
        age = telegram.first_post_at(handle) if need_age and any(I.A.detect.classify(p.text, p.buttons) for p in posts) else None
    except SourceError as e:
        _scan_failed(source_id, e)
        if isinstance(e, RateLimited):
            raise
        return
    posts = list({p.url: p for p in posts}.values())
    if info:
        with I.INGEST_LOCK, session_scope() as s:
            src = s.get(Source, source_id)
            src.title, src.description, src.avatar_url = (info.title or handle)[:300], info.description, info.avatar_url
            src.subscribers, src.platform_verified = info.subscribers, info.verified
            src.url = f"https://t.me/{handle}"
            old = [p.views for p in info.posts if p.views and utcnow() - p.published_at > timedelta(hours=12)]
            src.avg_views = round(sum(old) / len(old)) if old else src.avg_views
            src.first_post_at = age or src.first_post_at
            src.last_post_at = max((p.published_at for p in info.posts), default=src.last_post_at)
    crawled_feed = kind != "telegram"
    stat = _ingest_many(posts, None if crawled_feed else source_id)
    with I.INGEST_LOCK, session_scope() as s:
        src = s.get(Source, source_id)
        src.last_scanned_at, src.last_error, src.error_count = utcnow(), None, 0
        src.next_scan_at = utcnow() + timedelta(minutes=interval_for(s, src))
        if kind == "telegram" and stat.get("results") and (gs := s.scalars(select(Giveaway).where(Giveaway.source_id == src.id, Giveaway.status == "active")).all()):
            sf = I.facts(s, src)
            for g in gs:
                I.reassess(s, g, sf)
        if kind == "gamerpower":
            live = {p.url for p in posts}
            for g in s.scalars(select(Giveaway).join(Source).where(Source.kind == kind, Giveaway.status == "active")):
                if g.url not in live:
                    I.set_status(s, g, "ended")
    log.info("Скан %s/%s: %s", kind, handle, stat)


def _scan_failed(source_id: int, e: SourceError) -> None:
    with I.INGEST_LOCK, session_scope() as s:
        src = s.get(Source, source_id)
        src.last_error, src.error_count, src.last_scanned_at = str(e), src.error_count + 1, utcnow()
        gone = isinstance(e, SourceGone)
        src.next_scan_at = utcnow() + timedelta(minutes=min(1440, interval_for(s, src) * 2**min(src.error_count, 5)))
        if gone and (src.origin == "discovered" or src.error_count >= 3):
            src.enabled = False  # закрыт, переименован или это не канал
        name = f"{src.kind}/{src.handle}"
        quiet = gone and src.origin == "discovered"
    log.info("Источник %s: %s", name, e)
    if not quiet:
        record("warning", "scan", f"{name}: {e}")


def run_query(query_id: int) -> None:
    with session_scope() as s:
        q = s.get(SearchQuery, query_id)
        if not q:
            return
        text = q.text
        # активные каналы с розыгрышами: внутри них есть поиск по словам
        top = s.execute(
            select(Source.id, Source.handle).join(Giveaway).where(Source.kind == "telegram", Source.enabled, Giveaway.published_at > utcnow() - timedelta(days=30))
            .group_by(Source.id, Source.handle).order_by(func.count().desc()).limit(QUERY_CHANNELS)
        ).all()
    total, errors = 0, []
    handles: list[str] = []
    for fn in (telegram.search_tgramsearch, telegram.search_lyzem):
        try:
            handles += fn(text)
        except SourceError as e:
            errors.append(str(e))
    with I.INGEST_LOCK, session_scope() as s:
        _discover(s, set(handles))
    for sid, handle in top:
        try:
            total += _ingest_many(telegram.fetch_channel(handle, query=text).posts, sid, text).get("new", 0)
        except RateLimited:
            errors.append("t.me: слишком много запросов")
            break
        except SourceError as e:
            errors.append(str(e))
    for kind, ft in feeds.FEEDS.items():
        if ft.search and feeds.is_configured(kind):
            try:
                total += _ingest_many(ft.fetch("", query=text), None, text).get("new", 0)
            except SourceError as e:
                errors.append(str(e))
    if get_settings().brave_api_key:
        try:
            hits = [r["url"] for r in feeds.brave(f"site:t.me {text}")]
            with I.INGEST_LOCK, session_scope() as s:
                _discover(s, {n.lower() for u in hits if (n := I.A.tg_name(u)) and not n.startswith("+") and not n.lower().endswith("bot")})
        except SourceError as e:
            errors.append(str(e))
    with I.INGEST_LOCK, session_scope() as s:
        q = s.get(SearchQuery, query_id)
        if q:
            q.last_run_at, q.next_run_at = utcnow(), utcnow() + timedelta(hours=6)
            q.found_total += total
    if errors:
        record("warning", "query", f"«{text}»: " + "; ".join(sorted(set(errors))))


def recheck(giveaway_id: int) -> None:
    with session_scope() as s:
        g = s.get(Giveaway, giveaway_id)
        if not g:
            return
        kind, url, sid = g.source.kind, g.url, g.source_id
    if kind == "telegram":
        post, supported = telegram.fetch_post(url), True
    elif kind == "tiktok":
        try:
            post, supported = feeds.tiktok_video(url), True
        except SourceGone:
            post, supported = None, True
    else:
        post, supported = None, False
    with I.INGEST_LOCK, session_scope() as s:
        g = s.get(Giveaway, giveaway_id)
        if not g:
            return
        if not supported:
            g.last_checked_at = utcnow()
            I.set_status(s, g, I.compute_status(g))
        elif post is None:
            g.last_checked_at = utcnow()
            I.set_status(s, g, "deleted")
        else:
            I.ingest(s, post, s.get(Source, sid))


def refresh_rates() -> None:
    with session_scope() as s:
        rates.refresh(s)


def prune() -> None:
    old = utcnow() - timedelta(days=7)
    with I.INGEST_LOCK, session_scope() as s:
        s.execute(delete(Job).where(Job.status.in_(("done", "failed")), Job.finished_at < old))
        s.execute(delete(EventLog).where(EventLog.at < utcnow() - timedelta(days=30)))


HANDLERS = {"scan_source": scan_source, "run_query": run_query, "recheck": recheck, "refresh_rates": refresh_rates, "prune": prune}


# --- планировщик ---------------------------------------------------------------------------------

def tick() -> None:
    now = utcnow()
    with I.INGEST_LOCK, session_scope() as s:
        for src in s.scalars(select(Source).where(Source.enabled, Source.crawl, Source.next_scan_at <= now).order_by(Source.next_scan_at).limit(120)):
            if src.kind != "tgcatalog" and feeds.is_configured(src.kind):
                enqueue(s, "scan_source", {"source_id": src.id}, key=f"scan:{src.id}", priority=6 if src.origin == "discovered" and not src.last_scanned_at else 5)
        for q in s.scalars(select(SearchQuery).where(SearchQuery.enabled, or_(SearchQuery.next_run_at.is_(None), SearchQuery.next_run_at <= now))):
            enqueue(s, "run_query", {"query_id": q.id}, key=f"query:{q.id}", priority=7)
        fav = select(Favorite.giveaway_id)
        soon = or_(Giveaway.ends_at.between(now - timedelta(hours=6), now + timedelta(hours=6)), Giveaway.id.in_(fav))
        due = or_(
            and_(Giveaway.status == "active", or_(Giveaway.last_checked_at < now - timedelta(hours=4), and_(soon, Giveaway.last_checked_at < now - timedelta(minutes=45)))),
            and_(Giveaway.status == "ended", Giveaway.ends_at.between(now - timedelta(days=3), now - timedelta(minutes=10)), Giveaway.last_checked_at < Giveaway.ends_at),
            and_(Giveaway.status == "ended", Giveaway.ends_at > now - timedelta(days=3), Giveaway.last_checked_at < now - timedelta(hours=6)),
        )
        for gid in s.scalars(select(Giveaway.id).where(due, Giveaway.is_demo.is_(False)).order_by(Giveaway.last_checked_at).limit(60)):
            enqueue(s, "recheck", {"giveaway_id": gid}, key=f"recheck:{gid}", priority=4)


def expire_job() -> None:
    with I.INGEST_LOCK, session_scope() as s:
        I.expire(s)


def _claim() -> tuple[int, str, dict] | None:
    with session_scope() as s:
        ready = [Job.status == "pending", Job.run_after <= utcnow()]
        # запрос обходит десятки каналов и длится минуты: половину потоков держим для лент и перепроверок
        if s.scalar(select(func.count()).select_from(Job).where(Job.kind == "run_query", Job.status == "running")) >= max(1, get_settings().worker_threads // 2):
            ready.append(Job.kind != "run_query")
        cand = s.execute(select(Job.id, Job.kind, Job.payload).where(*ready).order_by(Job.priority, Job.id).limit(1)).first()
        if not cand:
            return None
        # условное обновление: задачу получит только один воркер, даже если процессов несколько
        done = s.execute(update(Job).where(Job.id == cand.id, Job.status == "pending").values(status="running", started_at=utcnow(), attempts=Job.attempts + 1))
        return (cand.id, cand.kind, cand.payload) if done.rowcount else (0, "", {})


def run_one() -> bool:
    job = _claim()
    if job is None:
        return False
    jid, kind, payload = job
    if not jid:
        return True
    error, delay = None, 60
    try:
        HANDLERS[kind](**payload)
    except RateLimited as e:
        error, delay = str(e), e.seconds
    except Exception as e:
        error = f"{type(e).__name__}: {e}"
        if not isinstance(e, SourceError):
            log.exception("Задача %s %s", kind, payload)
    with I.INGEST_LOCK, session_scope() as s:
        j = s.get(Job, jid)
        j.error, j.finished_at = error, utcnow()
        if error is None:
            j.status = "done"
        elif j.attempts < MAX_ATTEMPTS:
            j.status, j.run_after = "pending", utcnow() + timedelta(seconds=delay * j.attempts)
        else:
            j.status = "failed"
    if error and j.status == "failed":
        record("error", kind, f"{payload}: {error}")
    return True


class Worker:
    def __init__(self) -> None:
        self.stop = threading.Event()
        self.threads: list[threading.Thread] = []
        self.scheduler = BackgroundScheduler(timezone="UTC", job_defaults={"coalesce": True, "max_instances": 1, "misfire_grace_time": 60})

    def _loop(self) -> None:
        while not self.stop.is_set():
            try:
                if not run_one():
                    self.stop.wait(1.0)
            except Exception:
                log.exception("Сбой воркера")
                self.stop.wait(3.0)

    def start(self) -> None:
        with session_scope() as s:  # задачи, прерванные перезапуском
            s.execute(update(Job).where(Job.status == "running").values(status="pending"))
            enqueue(s, "refresh_rates", priority=1)
        now = utcnow()
        self.scheduler.add_job(tick, "interval", seconds=30, next_run_time=now + timedelta(seconds=1))
        self.scheduler.add_job(expire_job, "interval", minutes=1, next_run_time=now + timedelta(seconds=5))
        self.scheduler.add_job(lambda: self._enq("refresh_rates"), "interval", hours=1)
        self.scheduler.add_job(lambda: self._enq("prune"), "interval", hours=24)
        self.scheduler.start()
        for i in range(get_settings().worker_threads):
            t = threading.Thread(target=self._loop, name=f"worker-{i}", daemon=True)
            t.start()
            self.threads.append(t)
        log.info("Воркер запущен, потоков: %s", len(self.threads))

    @staticmethod
    def _enq(kind: str) -> None:
        with I.INGEST_LOCK, session_scope() as s:
            enqueue(s, kind)

    def shutdown(self) -> None:
        self.stop.set()
        self.scheduler.shutdown(wait=False)
        for t in self.threads:
            t.join(timeout=5)
