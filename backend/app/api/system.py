import re
from datetime import datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import case, delete, func, or_, select, text
from sqlalchemy.orm import Session

from .. import schemas as S
from .. import security
from ..config import get_settings
from ..db import get_db
from ..models import BotChat, Delivery, EventLog, Giveaway, Job, LinkCode, Notification, SearchQuery, Setting, Source, utcnow
from ..services import jobs, messages
from ..services.ingest import INGEST_LOCK, get_source, reassess
from ..sources import feeds

public = APIRouter(prefix="/api")
router = APIRouter(prefix="/api", dependencies=[security.Auth])
DB = Annotated[Session, Depends(get_db)]


@public.get("/health")
def health(db: DB):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


@public.get("/auth/me")
def me(request: Request):
    return {"authenticated": security.is_authenticated(request), "auth_required": bool(get_settings().admin_token)}


@public.post("/auth/login")
def login(body: S.LoginIn, response: Response):
    s = get_settings()
    if not s.admin_token:
        return {"ok": True}
    if not security.check_token(body.token):
        raise HTTPException(401, "Неверный токен")
    response.set_cookie(security.COOKIE, security.make_session(), max_age=security.SESSION_TTL, httponly=True, samesite="strict", secure=s.is_production and s.cookie_secure)
    return {"ok": True}


@public.post("/auth/logout")
def logout(response: Response):
    response.delete_cookie(security.COOKIE)
    return {"ok": True}


# --- поиск и очередь ---------------------------------------------------------------------------------

@router.post("/scan")
def start_scan(db: DB):
    """Внеочередной проход: активные источники сразу, затем поисковые запросы."""
    with INGEST_LOCK:
        due = db.scalars(select(Source).where(Source.enabled, Source.crawl, Source.origin != "discovered")).all()
        hot = db.scalars(select(Source).where(Source.enabled, Source.crawl, Source.origin == "discovered").join(Giveaway).group_by(Source.id).order_by(func.max(Giveaway.published_at).desc()).limit(60)).all()
        n = 0
        for src in {x.id: x for x in [*due, *hot]}.values():
            if src.kind != "tgcatalog" and feeds.is_configured(src.kind):
                n += jobs.enqueue(db, "scan_source", {"source_id": src.id}, key=f"scan:{src.id}", priority=2)
        for q in db.scalars(select(SearchQuery).where(SearchQuery.enabled)):
            n += jobs.enqueue(db, "run_query", {"query_id": q.id}, key=f"query:{q.id}", priority=3)
        db.commit()
    return {"queued": n, "started_at": utcnow()}


@router.get("/scan/status")
def scan_status(db: DB, since: datetime | None = None):
    if since and since.tzinfo is None:
        raise HTTPException(422, "since: нужен часовой пояс")
    since = since or utcnow() - timedelta(hours=1)
    live = dict(db.execute(select(Job.status, func.count()).where(Job.status.in_(("pending", "running")), Job.run_after <= utcnow() + timedelta(minutes=5)).group_by(Job.status)).all())
    running = db.scalars(select(Job).where(Job.status == "running").limit(6)).all()
    now = []
    for j in running:
        if j.kind == "scan_source" and (src := db.get(Source, j.payload["source_id"])):
            now.append(f"{feeds.FEEDS[src.kind].label}: {src.title or src.handle}")
        elif j.kind == "run_query" and (q := db.get(SearchQuery, j.payload["query_id"])):
            now.append(f"Запрос «{q.text}»")
        elif j.kind == "recheck":
            now.append("Проверка опубликованных конкурсов")
    return {
        "pending": live.get("pending", 0), "running": live.get("running", 0), "now": list(dict.fromkeys(now)),
        "done": db.scalar(select(func.count()).select_from(Job).where(Job.status == "done", Job.finished_at >= since)) or 0,
        "found": db.scalar(select(func.count()).select_from(Giveaway).where(Giveaway.found_at >= since, Giveaway.is_demo.is_(False))) or 0,
        "last_scan_at": db.scalar(select(func.max(Source.last_scanned_at))),
        "latest_id": db.scalar(select(func.max(Giveaway.id))) or 0,
        "worker_alive": bool((last := db.scalar(select(func.max(Job.finished_at)))) and last > utcnow() - timedelta(minutes=15)) or bool(live.get("running")),
    }


@router.get("/queries", response_model=list[S.QueryOut])
def queries(db: DB):
    return db.scalars(select(SearchQuery).order_by(SearchQuery.builtin, SearchQuery.id)).all()


@router.post("/queries", response_model=S.QueryOut, status_code=201)
def add_query(body: S.QueryIn, db: DB):
    with INGEST_LOCK:
        if db.scalar(select(SearchQuery.id).where(func.lower(SearchQuery.text) == body.text.lower())):
            raise HTTPException(409, "Такой запрос уже есть")
        if (db.scalar(select(func.count()).select_from(SearchQuery)) or 0) >= 60:
            raise HTTPException(409, "Не больше 60 запросов")
        q = SearchQuery(text=body.text, language=body.language)
        db.add(q)
        db.flush()
        jobs.enqueue(db, "run_query", {"query_id": q.id}, key=f"query:{q.id}", priority=1)
        db.commit()
    return q


@router.post("/queries/{qid}/run")
def run_query(qid: int, db: DB):
    with INGEST_LOCK:
        if not db.get(SearchQuery, qid):
            raise HTTPException(404, "Запрос не найден")
        queued = jobs.enqueue(db, "run_query", {"query_id": qid}, key=f"query:{qid}", priority=1)
        db.commit()
    return {"queued": queued}


@router.patch("/queries/{qid}", response_model=S.QueryOut)
def patch_query(qid: int, body: S.QueryPatch, db: DB):
    q = db.get(SearchQuery, qid)
    if not q:
        raise HTTPException(404, "Запрос не найден")
    q.enabled = body.enabled
    db.commit()
    return q


@router.delete("/queries/{qid}", status_code=204)
def delete_query(qid: int, db: DB):
    db.execute(delete(SearchQuery).where(SearchQuery.id == qid))
    db.commit()
    return Response(status_code=204)


# --- источники ------------------------------------------------------------------------------------------

def _source_out(src: Source, n: int) -> dict:
    d = {c.key: getattr(src, c.key) for c in Source.__table__.columns}
    return {**d, "has_avatar": bool(src.avatar_url), "giveaways": n, "min_interval": feeds.FEEDS[src.kind].min_minutes}


@router.get("/sources")
def sources(db: DB, kind: S.Kind | None = None, q: Annotated[str | None, Query(max_length=80)] = None, state: Literal["all", "productive", "errors", "disabled"] = "productive",
            page: Annotated[int, Query(ge=1)] = 1, per_page: Annotated[int, Query(ge=1, le=100)] = 40):
    cnt = select(Giveaway.source_id, func.count().label("n")).group_by(Giveaway.source_id).subquery()
    n = func.coalesce(cnt.c.n, 0)
    c = []
    if kind:
        c.append(Source.kind == kind)
    if q:
        c.append(or_(func.lower(Source.title).contains(q.lower(), autoescape=True), Source.handle.contains(q.lower().lstrip("@"), autoescape=True)))
    if state == "productive":
        c += [Source.enabled, or_(n > 0, Source.origin != "discovered")]
    elif state == "errors":
        c.append(Source.last_error.is_not(None))
    elif state == "disabled":
        c.append(Source.enabled.is_(False))
    base = select(Source, n).outerjoin(cnt, cnt.c.source_id == Source.id).where(*c)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.execute(base.order_by(case((Source.kind == "telegram", 1), else_=0), n.desc(), Source.id).offset((page - 1) * per_page).limit(per_page)).all()
    return {"items": [S.SourceOut.model_validate(_source_out(s, k)) for s, k in rows], "total": total, "page": page, "pages": max(1, -(-total // per_page))}


@router.get("/sources/kinds")
def source_kinds(db: DB):
    rows = {k: (a, b, c) for k, a, b, c in db.execute(select(Source.kind, func.sum(case((Source.crawl & Source.enabled, 1), else_=0)), func.max(Source.last_scanned_at), func.sum(case((Source.last_error.is_not(None) & Source.enabled, 1), else_=0))).group_by(Source.kind))}
    found = dict(db.execute(select(Source.kind, func.count()).select_from(Giveaway).join(Source, Giveaway.source_id == Source.id).where(Giveaway.is_demo.is_(False)).group_by(Source.kind)).all())
    q_last = db.scalar(select(func.max(SearchQuery.last_run_at)))
    out = []
    for k, f in feeds.FEEDS.items():
        n, last, err = rows.get(k, (0, None, 0))
        if k == "tgcatalog":
            n, last = 2, q_last
        last = last if last is None or isinstance(last, datetime) else datetime.fromisoformat(str(last))
        out.append({"kind": k, "label": f.label, "note": f.note, "configured": feeds.is_configured(k), "needs": [x.upper() for x in f.needs], "default_minutes": f.default_minutes,
                    "min_minutes": f.min_minutes, "sources": n or 0, "errors": err or 0, "last_scanned_at": last, "giveaways": found.get(k, 0)})
    return out


@router.post("/sources", status_code=201)
def add_source(body: S.SourceIn, db: DB):
    raw = body.handle.strip()
    if body.kind == "telegram":
        raw = re.sub(r"^(?:https?://)?(?:www\.)?(?:t|telegram)\.me/(?:s/)?|^@", "", raw).split("/")[0].split("?")[0]
        ok, url = re.fullmatch(r"[A-Za-z]\w{3,31}", raw), f"https://t.me/{raw}"
    elif body.kind == "reddit":
        raw = re.sub(r"^(?:https?://(?:www\.|old\.)?reddit\.com)?/?(?:r/)?", "", raw).strip("/")
        ok, url = re.fullmatch(r"\w{2,21}", raw), f"https://www.reddit.com/r/{raw}/"
    else:
        raw = raw.lstrip("#")
        ok, url = re.fullmatch(r"\w{2,60}", raw), f"https://mastodon.social/tags/{raw}"
    if not ok:
        raise HTTPException(422, "Не похоже на имя публичного источника")
    with INGEST_LOCK:
        src, created = get_source(db, body.kind, raw, origin="user", url=url)
        if not created and src.enabled and src.crawl:
            raise HTTPException(409, "Этот источник уже добавлен")
        src.enabled, src.crawl, src.origin, src.error_count, src.last_error, src.next_scan_at = True, True, "user", 0, None, utcnow()
        if feeds.is_configured(body.kind):
            jobs.enqueue(db, "scan_source", {"source_id": src.id}, key=f"scan:{src.id}", priority=1)
        db.commit()
    return S.SourceOut.model_validate(_source_out(src, 0))


@router.patch("/sources/{sid}")
def patch_source(sid: int, body: S.SourcePatch, db: DB):
    with INGEST_LOCK:
        src = db.get(Source, sid)
        if not src:
            raise HTTPException(404, "Источник не найден")
        if body.enabled is not None:
            src.enabled = body.enabled
            if body.enabled:
                src.error_count, src.last_error, src.next_scan_at = 0, None, utcnow()
        if body.interval_minutes is not None:
            low = feeds.FEEDS[src.kind].min_minutes
            if 0 < body.interval_minutes < low:
                raise HTTPException(422, f"Для этого источника — не чаще раза в {low} мин")
            src.interval_minutes = body.interval_minutes or None
            if src.crawl and src.last_scanned_at:
                src.next_scan_at = src.last_scanned_at + timedelta(minutes=jobs.interval_for(db, src))
        if body.trusted is not None:
            src.trusted = body.trusted
            db.flush()
            for g in db.scalars(select(Giveaway).where(Giveaway.source_id == sid)):
                reassess(db, g)
        db.commit()
        n = db.scalar(select(func.count()).select_from(Giveaway).where(Giveaway.source_id == sid)) or 0
    return S.SourceOut.model_validate(_source_out(src, n))


@router.get("/logs")
def logs(db: DB, limit: Annotated[int, Query(ge=1, le=200)] = 50):
    return [{"id": e.id, "at": e.at, "level": e.level, "component": e.component, "message": e.message} for e in db.scalars(select(EventLog).order_by(EventLog.id.desc()).limit(limit))]


# --- уведомления и бот --------------------------------------------------------------------------------------

@router.get("/notifications")
def notifications(db: DB, event: Literal["new", "stars", "nft", "ending", "changed", "results", "danger"] | None = None, limit: Annotated[int, Query(ge=1, le=100)] = 40):
    q = select(Notification).order_by(Notification.id.desc()).limit(limit)
    if event:
        q = q.where(Notification.event == event)
    return [{
        "id": n.id, "event": n.event, "label": messages.EVENTS[n.event], "created_at": n.created_at, "giveaway_id": n.giveaway_id, "title": n.giveaway.title,
        "detail": n.detail and ", ".join(messages.FIELDS.get(d.strip(), d.strip()) for d in n.detail.split(",")), "prize_type": n.giveaway.prize_type, "prize_text": n.giveaway.prize_text,
        "winners_count": n.giveaway.winners_count, "ends_at": n.giveaway.ends_at, "source": n.giveaway.source.title, "url": n.giveaway.url, "is_demo": n.giveaway.is_demo,
        "sent": sum(d.status == "sent" for d in n.deliveries), "failed": sum(d.status == "failed" for d in n.deliveries),
    } for n in db.scalars(q)]


@router.get("/bot")
def bot_status(db: DB):
    s = get_settings()
    beat = db.get(Setting, "bot_heartbeat")
    alive = bool(beat and datetime.fromisoformat(beat.value["at"]) > utcnow() - timedelta(minutes=2))
    chats = db.scalars(select(BotChat).order_by(BotChat.linked_at)).all()
    return {
        "configured": bool(s.telegram_bot_token), "alive": alive, "username": (beat.value.get("username") if beat else "") or s.telegram_bot_username,
        "emulator": bool(s.telegram_api_base), "events": messages.EVENTS,
        "chats": [{"chat_id": str(c.chat_id), "enabled": c.enabled, "events": {**messages.DEFAULT_EVENTS, **c.events}, "linked_at": c.linked_at} for c in chats],
        "sent_24h": db.scalar(select(func.count()).select_from(Delivery).where(Delivery.status == "sent", Delivery.at > utcnow() - timedelta(hours=24))) or 0,
    }


@router.post("/bot/link")
def bot_link(db: DB):
    st = bot_status(db)
    if not st["username"]:
        raise HTTPException(409, "Бот ещё не запущен: задайте TELEGRAM_BOT_TOKEN и запустите процесс бота")
    code, digest = security.new_link_code()
    db.execute(delete(LinkCode).where(LinkCode.expires_at < utcnow()))
    db.add(LinkCode(code_hash=digest, expires_at=utcnow() + timedelta(minutes=10)))
    db.commit()
    return {"url": f"https://t.me/{st['username']}?start={code}", "command": f"/start {code}", "expires_in": 600}


@router.patch("/bot/chats/{chat_id}")
def patch_chat(chat_id: int, body: S.ChatPatch, db: DB):
    c = db.get(BotChat, chat_id)
    if not c:
        raise HTTPException(404, "Чат не привязан")
    c.enabled, c.events = body.enabled, body.events.model_dump()
    db.commit()
    return {"ok": True}


@router.delete("/bot/chats/{chat_id}", status_code=204)
def unlink_chat(chat_id: int, db: DB):
    if c := db.get(BotChat, chat_id):
        db.execute(delete(Delivery).where(Delivery.chat_id == chat_id))
        db.delete(c)
        db.commit()
    return Response(status_code=204)


@router.post("/bot/test")
def bot_test(db: DB):
    """Тестовое уведомление на DEMO-записи: проходит весь путь до Telegram."""
    from ..demo import demo_giveaway

    with INGEST_LOCK:
        g = demo_giveaway(db)
        db.add(Notification(event="stars", giveaway_id=g.id, key=f"demo-{utcnow().timestamp():.0f}"))
        db.commit()
    return {"ok": True, "chats": db.scalar(select(func.count()).select_from(BotChat).where(BotChat.enabled)) or 0}
