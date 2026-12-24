from datetime import datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session

from .. import schemas as S
from ..db import get_db
from ..models import Evidence, Favorite, Giveaway, GiveawayChange, GiveawayMirror, GiveawayPrize, Source, utcnow
from ..security import Auth
from ..services import images
from ..services import ready as R

router = APIRouter(prefix="/api", dependencies=[Auth])
DB = Annotated[Session, Depends(get_db)]
FINISHED = ("ended", "results", "deleted")


class Filters(BaseModel):
    q: str | None = Query(None, max_length=120)
    prize: list[S.PrizeType] = Query(default=[])
    source: list[S.Kind] = Query(default=[])
    source_id: int | None = None
    verdict: list[S.Verdict] = Query(default=[])
    status: list[S.Status] = Query(default=[])
    topic: list[str] = Query(default=[], max_length=12)
    language: list[Literal["ru", "uk", "en"]] = Query(default=[])
    ends_within_hours: int | None = Query(None, ge=1, le=24 * 365)
    ends_known: bool | None = None
    winners_min: int | None = Query(None, ge=1)
    winners_max: int | None = Query(None, ge=1)
    prize_min: float | None = Query(None, ge=0)
    prize_max: float | None = Query(None, ge=0)
    found_after: datetime | None = None
    favorites: bool = False
    demo: bool = True


def conditions(f: Filters) -> list[ColumnElement[bool]]:
    G, now = Giveaway, utcnow()
    c: list[ColumnElement[bool]] = []
    if f.q and (words := f.q.lower().split()[:8]):
        hay = func.lower(G.title + " " + G.description + " " + func.coalesce(G.prize_text, ""))
        for w in words:
            c.append(hay.contains(w, autoescape=True))
    if f.prize:
        c.append(G.id.in_(select(GiveawayPrize.giveaway_id).where(GiveawayPrize.type.in_(f.prize))) | (G.prize_type.in_(f.prize)))
    if f.source:
        c.append(G.source_id.in_(select(Source.id).where(Source.kind.in_(f.source))))
    if f.source_id:
        c.append(or_(G.source_id == f.source_id, G.id.in_(select(GiveawayMirror.giveaway_id).where(GiveawayMirror.source_id == f.source_id))))
    for vals, col in ((f.verdict, G.verdict), (f.status, G.status), (f.topic, G.topic), (f.language, G.language)):
        if vals:
            c.append(col.in_(vals))
    if f.ends_within_hours:
        c.append(G.ends_at.between(now, now + timedelta(hours=f.ends_within_hours)))
    if f.ends_known is not None:
        c.append(G.ends_at.is_not(None) if f.ends_known else G.ends_at.is_(None))
    for v, col, op in ((f.winners_min, G.winners_count, "ge"), (f.winners_max, G.winners_count, "le"), (f.prize_min, G.prize_usd, "ge"), (f.prize_max, G.prize_usd, "le")):
        if v is not None:
            c.append(col >= v if op == "ge" else col <= v)
    if f.found_after:
        if f.found_after.tzinfo is None:
            raise HTTPException(422, "found_after: нужен часовой пояс")
        c.append(G.found_at > f.found_after)
    if f.favorites:
        c.append(G.id.in_(select(Favorite.giveaway_id)))
    if not f.demo:
        c.append(G.is_demo.is_(False))
    return c


def decorate(g: Giveaway, favs: set[int]) -> Giveaway:
    g.has_image = bool(g.image_url)
    g.source.has_avatar = bool(g.source.avatar_url)
    g.favorite = g.id in favs
    return g


def _favs(db: Session, ids: list[int]) -> set[int]:
    return set(db.scalars(select(Favorite.giveaway_id).where(Favorite.giveaway_id.in_(ids))))


ORDER = {
    "newest": lambda G: (G.published_at.desc(),),
    "ending": lambda G: (G.ends_at.is_(None), G.ends_at.asc()),
    "prize": lambda G: (G.prize_usd.is_(None), G.prize_usd.desc()),
    "winners": lambda G: (G.winners_count.is_(None), G.winners_count.desc()),
    "transparency": lambda G: (G.transparency.desc(), G.score.desc()),
}


@router.get("/giveaways", response_model=S.Page)
def list_giveaways(db: DB, f: Annotated[Filters, Query()], sort: S.Sort = "newest", page: Annotated[int, Query(ge=1, le=10_000)] = 1, per_page: Annotated[int, Query(ge=1, le=60)] = 24):
    c = conditions(f)
    if sort == "ending" and not f.status:
        c.append(Giveaway.status == "active")
    total = db.scalar(select(func.count()).select_from(Giveaway).where(*c)) or 0
    items = db.scalars(select(Giveaway).where(*c).order_by(*ORDER[sort](Giveaway), Giveaway.id.desc()).offset((page - 1) * per_page).limit(per_page)).all()
    favs = _favs(db, [g.id for g in items])
    return {"items": [decorate(g, favs) for g in items], "total": total, "page": page, "pages": max(1, -(-total // per_page))}


@router.get("/ready", response_model=S.ReadyPage)
def list_ready(db: DB, prize: S.PrizeType | None = None, page: Annotated[int, Query(ge=1, le=10_000)] = 1, per_page: Annotated[int, Query(ge=1, le=60)] = 12):
    """Конкурсы с понятными правилами и сроком, без оплаты и подозрительных условий. Участие остаётся за человеком."""
    found = [g for g in R.ready(db) if not prize or prize in {g.prize_type, *(p.type for p in g.prizes)}]
    items = found[(page - 1) * per_page : page * per_page]
    favs = _favs(db, [g.id for g in items])
    for g in items:
        decorate(g, favs).steps = R.steps(g)
    return {"items": items, "total": len(found), "page": page, "pages": max(1, -(-len(found) // per_page))}


def _get(db: Session, gid: int) -> Giveaway:
    g = db.get(Giveaway, gid)
    if not g:
        raise HTTPException(404, "Конкурс не найден")
    return g


@router.get("/giveaways/{gid}", response_model=S.Detail)
def get_giveaway(gid: int, db: DB):
    g = decorate(_get(db, gid), _favs(db, [gid]))
    for m in g.mirrors:
        m.source.has_avatar = bool(m.source.avatar_url)
    g.evidence = db.scalars(select(Evidence).where(Evidence.source_id == g.source_id).order_by(Evidence.kind == "results", Evidence.at.desc()).limit(6)).all()
    return g


@router.get("/giveaways/{gid}/image")
def image(gid: int, db: DB):
    return images.serve(_get(db, gid).image_url)


@router.get("/sources/{sid}/avatar")
def avatar(sid: int, db: DB):
    src = db.get(Source, sid)
    return images.serve(src.avatar_url if src else None)


@router.put("/favorites/{gid}", status_code=204)
def add_favorite(gid: int, db: DB):
    _get(db, gid)
    if not db.get(Favorite, gid):
        db.add(Favorite(giveaway_id=gid))
        db.commit()
    return Response(status_code=204)


@router.delete("/favorites/{gid}", status_code=204)
def del_favorite(gid: int, db: DB):
    if fav := db.get(Favorite, gid):
        db.delete(fav)
        db.commit()
    return Response(status_code=204)


class ChangeRow(S.ChangeOut):
    giveaway_id: int
    title: str
    source_title: str
    is_demo: bool


@router.get("/changes", response_model=list[ChangeRow])
def changes(db: DB, limit: Annotated[int, Query(ge=1, le=200)] = 60, conditions_only: bool = True):
    q = select(GiveawayChange, Giveaway).join(Giveaway).order_by(GiveawayChange.at.desc()).limit(limit)
    if conditions_only:
        q = q.where(GiveawayChange.field != "status")
    return [{**{k: getattr(c, k) for k in ("id", "at", "field", "old", "new")}, "giveaway_id": g.id, "title": g.title, "source_title": g.source.title, "is_demo": g.is_demo} for c, g in db.execute(q)]


@router.get("/stats")
def stats(db: DB, days: Annotated[int, Query(ge=7, le=90)] = 30):
    G, now = Giveaway, utcnow()
    real = G.is_demo.is_(False)

    def n(*c) -> int:
        return db.scalar(select(func.count()).select_from(G).where(real, *c)) or 0

    def has(t: str):
        return G.id.in_(select(GiveawayPrize.giveaway_id).where(GiveawayPrize.type == t))

    since = now - timedelta(days=days)
    per_day: dict[str, dict[str, int]] = {(now - timedelta(days=i)).date().isoformat(): {"published": 0, "ended": 0} for i in range(days - 1, -1, -1)}
    for col, key in ((G.published_at, "published"), (G.ended_at, "ended")):
        for ts in db.scalars(select(col).where(real, col >= since)):
            if (d := ts.date().isoformat()) in per_day:
                per_day[d][key] += 1
    by_kind = db.execute(select(Source.kind, func.count()).select_from(G).join(Source, G.source_id == Source.id).where(real).group_by(Source.kind)).all()
    by_type = db.execute(select(GiveawayPrize.type, func.count(func.distinct(GiveawayPrize.giveaway_id))).join(G, G.id == GiveawayPrize.giveaway_id).where(real).group_by(GiveawayPrize.type)).all()
    top = db.execute(select(Source.id, Source.title, Source.kind, func.count().label("n")).select_from(G).join(Source, G.source_id == Source.id).where(real).group_by(Source.id, Source.title, Source.kind).order_by(func.count().desc()).limit(8)).all()
    verified_sources = db.scalar(select(func.count(func.distinct(G.source_id))).where(real, G.verdict == "verified")) or 0
    return {
        "total": n(), "active": n(G.status == "active"), "ended": n(G.status.in_(FINISHED)), "results": n(G.status == "results"),
        "stars": n(has("stars")), "nft": n(has("nft")), "stars_active": n(has("stars"), G.status == "active"), "nft_active": n(has("nft"), G.status == "active"),
        "new_24h": n(G.published_at >= now - timedelta(hours=24)), "ending_soon": n(G.status == "active", G.ends_at.between(now, now + timedelta(hours=24))),
        "dangerous": n(G.verdict == "dangerous"), "verified_sources": verified_sources,
        "sources_total": db.scalar(select(func.count()).select_from(Source).where(Source.enabled, Source.crawl)) or 0,
        "sources_scanned": db.scalar(select(func.count()).select_from(Source).where(Source.enabled, Source.crawl, Source.last_scanned_at.is_not(None))) or 0,
        "per_day": [{"date": d, **v} for d, v in per_day.items()],
        "by_type": [{"key": k, "count": c} for k, c in sorted(by_type, key=lambda r: -r[1])],
        "by_topic": [{"key": k, "count": c} for k, c in db.execute(select(G.topic, func.count()).where(real).group_by(G.topic).order_by(func.count().desc()))],
        "by_kind": [{"key": k, "count": c} for k, c in sorted(by_kind, key=lambda r: -r[1])],
        "by_verdict": [{"key": k, "count": c} for k, c in db.execute(select(G.verdict, func.count()).where(real).group_by(G.verdict))],
        "top_sources": [{"id": i, "title": t, "kind": k, "count": c} for i, t, k, c in top],
    }
