"""DEMO-записи: python -m backend.app.demo [--clear]. Помечены is_demo и не входят в статистику."""
import sys
from datetime import timedelta

from sqlalchemy import delete, select

from .analysis.analyze import RawPost, analyze
from .db import session_scope
from .models import Giveaway, Source, utcnow
from .services import ingest as I

SAMPLES = {
    "demo-stars": "DEMO · Розыгрыш 500 Telegram Stars\n\nУсловия участия:\n1. Подписаться на @demo_channel\n2. Нажать «Участвовать»\n\nПобедителей: 5, выберет рандомайзер.\nИтоги через 48 часов",
    "demo-danger": "DEMO · Розыгрыш 10000 USDT\n\nКак участвовать:\n1. Подключите кошелёк на сайте\n2. Введите seed-фразу для подтверждения\n3. Отправьте 5 TON за комиссию, чтобы получить приз\n\nПобедителей: 100\nИтоги завтра в 20:00 МСК",
}


def _make(s, key: str) -> Giveaway:
    url = f"https://example.com/{key}"
    if g := s.scalar(select(Giveaway).where(Giveaway.url == url)):
        return g
    src, _ = I.get_source(s, "telegram", "demo_channel", crawl=False, title="DEMO-канал", url="https://example.com/demo")
    post = RawPost("telegram", "demo_channel", url, SAMPLES[key], utcnow() - timedelta(minutes=5))
    a = analyze(post)
    g = Giveaway(source_id=src.id, source=src, url=url, published_at=post.published_at, status="active", is_demo=True, title="", description="", text_hash="")
    I._apply(s, g, a, post)
    s.add(g)
    s.flush()
    I.reassess(s, g)
    s.flush()
    return g


def demo_giveaway(s) -> Giveaway:
    return _make(s, "demo-stars")


def main() -> None:
    with session_scope() as s:
        if "--clear" in sys.argv:
            ids = select(Giveaway.id).where(Giveaway.is_demo)
            for g in s.scalars(select(Giveaway).where(Giveaway.id.in_(ids))).unique().all():
                s.delete(g)
            s.flush()
            s.execute(delete(Source).where(Source.handle == "demo_channel"))
            print("DEMO-записи удалены")
        else:
            for k in SAMPLES:
                print("DEMO", _make(s, k).id)


if __name__ == "__main__":
    main()
