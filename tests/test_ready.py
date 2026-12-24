"""Раздел «Готовы к участию» и ошибки разбора, найденные при ручном чтении публикаций."""
from datetime import timedelta

import pytest
from sqlalchemy import select

from backend.app.models import Giveaway, GiveawayChange, SearchQuery, utcnow
from backend.app.services import ingest as I
from backend.app.services import ready as R
from backend.app.services.seed import seed
from tests.test_analysis import run
from tests.test_ingest import TEXT, post, src

SHOP = ("🎁 Разыгрываем игровой ноутбук!\nПодарки ждут: 15 подарков\n🔥 скидка 844 руб\nКак участвовать:\n1) Подпишитесь на канал @shop_chan\n2) Жмите «Участвую!»\n"
        "🏆 22 декабря в 14:30 выберем 1 победителя\n⏰ Приз нужно забрать до 10.01.2027")


def test_claim_date_and_discount_are_not_deadline_and_prize():
    a = run(SHOP)
    assert a.ends_at.isoformat()[:16] == "2026-12-22T11:30"
    assert {p.type for p in a.prizes} == {"other"}


def test_example_date_is_not_deadline():
    a = run("Розыгрыш NFT для подписчиков\nУсловия: подписаться на канал и нажать «Участвовать»\nРезультаты в фиксированное время, например, 27 июля в 20:00 МСК")
    assert a.ends_at is None


def test_digest_is_skipped():
    assert run("Активные розыгрыши Обновлено 12/20/2026\n3 NFT-подарка Канал А Итоги 25 декабря в 13:45\n1 NFT-подарок Канал Б Итоги 26 декабря в 08:45\nУчаствуйте") is None


def test_ready_list_and_steps(client, db):
    s = src(db)
    I.ingest(db, post(1), s)
    db.commit()
    r = client.get("/api/ready").json()
    assert r["total"] == 1
    steps = r["items"][0]["steps"]
    assert steps[0]["url"] == "https://t.me/chan_a/1"
    assert {"text": "Подпишитесь: @some_channel", "url": "https://t.me/some_channel"} in steps
    assert any("кнопку участия" in x["text"] for x in steps)
    assert client.get("/api/ready?prize=nft").json()["total"] == 0


@pytest.mark.parametrize(("extra", "why"), [
    ("3. Подключить криптокошелёк", "кошел"), ("3. Сделать рассылку", "рассылк"), ("3. Пополнить баланс на 100 рублей", "пополнение"),
    ("Только для жителей РБ, 18+", "стране"), ("3. Отправить номер карты", "личные данные"), ("+1 билет за каждые купленные 500 звёзд", "покупк"),
    ("Участвуют все, у кого оплачена подписка", "покупк"), ("3. Регистрируемся на BingX", "криптобирж"),
])
def test_not_ready(db, extra, why):
    d = (utcnow() + timedelta(days=3)).strftime("%d.%m.%Y")
    I.ingest(db, post(1, text=TEXT.replace("Победителей", extra + "\nПобедителей").format(n=100, d=d, c=5)), src(db))
    g = db.scalar(select(Giveaway))
    assert g.ends_at and g.status == "active"
    assert any(why in p.lower() for p in R.problems(g)), R.problems(g)
    assert R.ready(db) == []


def test_better_analysis_reaches_old_rows_silently(db):
    s = src(db)
    I.ingest(db, post(1), s)
    g = db.scalar(select(Giveaway))
    g.prize_text, g.ends_at = "выдумка старого разбора", None
    db.flush()
    I.ingest(db, post(1), s)
    assert g.prize_text == "100 Stars" and g.ends_at
    assert not db.scalar(select(GiveawayChange.id))


def test_new_queries_reach_old_base_once(db):
    db.add(SearchQuery(text="розыгрыш звёзд", language="ru", builtin=True))
    db.commit()
    seed(db)
    total = len(db.scalars(select(SearchQuery)).all())
    assert total > 14
    db.delete(db.scalar(select(SearchQuery).where(SearchQuery.text == "розыгрыш TON")))
    db.commit()
    seed(db)
    assert len(db.scalars(select(SearchQuery)).all()) == total - 1


@pytest.mark.parametrize(("text", "prize", "winners"), [
    ("Розыгрыш 5.000 Звезд ⭐️\n\nИтоги утром ☀️\n\nУчаствую ✅", "5 000 Stars", None),
    ("🎁 РАНДОМ НФТ- БЕСПЛАТНО!\n\n✅ Подписка на канал\n\n🎲 Бот случайно выберет 3 Нфт и 3-ох победителей.\n\nБуст на удачу 🍀", "NFT × 3", 3),
])
def test_short_real_posts_are_found(text, prize, winners):
    a = run(text)
    assert a and a.kind == "giveaway"
    assert (a.prize_text, a.winners_count) == (prize, winners)
