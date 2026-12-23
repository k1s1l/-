"""Начальный набор источников и поисковых запросов."""
import json

from sqlalchemy import select

from ..config import ROOT
from ..models import SearchQuery, Source, utcnow
from .ingest import get_source

SEED_FILE = ROOT / "database" / "seed.json"


def seed(s) -> None:
    data = json.loads(SEED_FILE.read_text("utf-8"))
    if not s.scalar(select(Source.id).limit(1)):
        for h in data["telegram"]:
            get_source(s, "telegram", h, origin="seed", url=f"https://t.me/{h}")
        for f in data["feeds"]:
            src, _ = get_source(s, f["kind"], f["handle"], origin="seed", title=f["title"], url=f["url"])
            src.next_scan_at = utcnow()
    if not s.scalar(select(SearchQuery.id).limit(1)):
        for q in data["queries"]:
            s.add(SearchQuery(text=q["text"], language=q["lang"], builtin=True))
    s.commit()
