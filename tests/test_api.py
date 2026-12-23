from datetime import timedelta

import pytest
from sqlalchemy import select

from backend.app import security
from backend.app.config import Settings, get_settings
from backend.app.demo import demo_giveaway
from backend.app.models import BotChat, Giveaway, LinkCode, Notification, Setting, utcnow
from backend.app.services import ingest as I
from tests.test_ingest import post, src


@pytest.fixture
def data(db):
    s = src(db)
    I.ingest(db, post(1, n=100, days=1), s)
    I.ingest(db, post(2, n=5000, days=6), s)
    nft = "Розыгрыш NFT-подарка для своих\nУсловия: подписаться на @other_chan и сделать репост\nПризовых мест: 40\nИтоги через 10 дней"
    I.ingest(db, post(3, text=nft), s)
    db.commit()
    return db


def ids(client, q):
    r = client.get(f"/api/giveaways?{q}")
    assert r.status_code == 200, r.text
    return [g["url"].rsplit("/", 1)[1] for g in r.json()["items"]]


def test_filters_and_sort(client, data):
    assert set(ids(client, "prize=stars")) == {"1", "2"}
    assert ids(client, "prize=nft") == ["3"]
    assert ids(client, "sort=prize")[:2] == ["2", "1"]
    assert ids(client, "sort=ending")[0] == "1"
    assert ids(client, "sort=winners")[0] == "3"
    assert ids(client, "winners_min=10") == ["3"]
    assert ids(client, "prize_min=10&prize_max=1000") == ["2"]
    assert ids(client, "ends_within_hours=72") == ["1"]
    assert set(ids(client, "q=РОЗЫГРЫШ")) == {"1", "2", "3"}  # кириллица без учёта регистра
    assert ids(client, "q=5000") == ["2"]
    assert ids(client, "source=reddit") == [] and len(ids(client, "source=telegram&verdict=review&verdict=insufficient")) == 3
    assert ids(client, "status=ended") == []


@pytest.mark.parametrize("q", ["prize=evil", "sort=id;drop", "page=0", "per_page=1000", "winners_min=abc", "ends_within_hours=-1"])
def test_validation(client, q):
    assert client.get(f"/api/giveaways?{q}").status_code == 422


@pytest.mark.parametrize("q", ["' OR 1=1 --", "%", "100%", "\\", "'; DROP TABLE giveaways; --"])
def test_injection_is_plain_text(client, data, q):
    r = client.get("/api/giveaways", params={"q": q})
    assert r.status_code == 200 and r.json()["total"] == 0
    assert client.get("/api/giveaways").json()["total"] == 3


def test_detail_favorites_stats(client, data):
    gid = data.scalar(select(Giveaway.id).order_by(Giveaway.id))
    d = client.get(f"/api/giveaways/{gid}").json()
    assert d["conditions"] and d["checks"] and d["source"]["handle"] == "chan_a" and not d["favorite"]
    assert client.put(f"/api/favorites/{gid}").status_code == 204
    assert client.put(f"/api/favorites/{gid}").status_code == 204
    assert ids(client, "favorites=true") == ["1"]
    assert client.delete(f"/api/favorites/{gid}").status_code == 204
    assert ids(client, "favorites=true") == []
    assert client.get("/api/giveaways/999999").status_code == 404
    st = client.get("/api/stats").json()
    assert (st["total"], st["stars"], st["nft"], st["active"]) == (3, 2, 1, 3) and len(st["per_day"]) == 30


def test_demo_is_marked_and_not_counted(client, data):
    demo_giveaway(data)
    data.commit()
    g = client.get("/api/giveaways").json()["items"]
    assert [x["is_demo"] for x in g].count(True) == 1
    assert client.get("/api/stats").json()["total"] == 3


def test_queries_and_sources(client, db):
    q = client.post("/api/queries", json={"text": "  розыгрыш   ps5 ", "language": "ru"})
    assert q.status_code == 201 and q.json()["text"] == "розыгрыш ps5"
    assert client.post("/api/queries", json={"text": "Розыгрыш PS5"}).status_code == 409
    assert client.post("/api/queries", json={"text": "a"}).status_code == 422
    assert client.delete(f"/api/queries/{q.json()['id']}").status_code == 204
    s = client.post("/api/sources", json={"kind": "telegram", "handle": "https://t.me/s/SomeChan?x=1"})
    assert s.status_code == 201 and s.json()["handle"] == "somechan"
    assert client.post("/api/sources", json={"kind": "telegram", "handle": "../../etc"}).status_code == 422
    sid = s.json()["id"]
    assert client.patch(f"/api/sources/{sid}", json={"interval_minutes": 1}).status_code == 422
    assert client.patch(f"/api/sources/{sid}", json={"interval_minutes": 60, "trusted": True}).json()["trusted"]
    assert client.get("/api/sources?state=all").json()["total"] == 1
    assert {k["kind"] for k in client.get("/api/sources/kinds").json()} >= {"telegram", "tiktok", "reddit", "youtube"}


def test_foreign_origin_rejected(client):
    assert client.post("/api/scan", headers={"origin": "https://evil.example"}).status_code == 403
    assert client.post("/api/scan", headers={"origin": "http://testserver"}).status_code == 200


def test_auth(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "admin_token", "a-very-secret-token")
    security.limiter.hits.clear()
    assert client.get("/api/health").status_code == 200
    for path in ("/api/giveaways", "/api/stats", "/api/logs", "/api/bot", "/api/notifications", "/api/giveaways/1/image"):
        assert client.get(path).status_code == 401
    assert client.post("/api/auth/login", json={"token": "wrong"}).status_code == 401
    assert client.get("/api/stats", cookies={"gh_session": "9999999999.forged"}).status_code == 401
    r = client.post("/api/auth/login", json={"token": "a-very-secret-token"})
    assert "HttpOnly" in r.headers["set-cookie"] and "strict" in r.headers["set-cookie"].lower()
    assert client.get("/api/stats").status_code == 200
    client.cookies.clear()
    assert client.get("/api/stats", headers={"Authorization": "Bearer a-very-secret-token"}).status_code == 200


def test_login_rate_limit(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "admin_token", "a-very-secret-token")
    security.limiter.hits.clear()
    codes = [client.post("/api/auth/login", json={"token": "x"}).status_code for _ in range(12)]
    assert codes[0] == 401 and codes[-1] == 429
    security.limiter.hits.clear()


def test_production_requires_token():
    with pytest.raises(ValueError):
        Settings(app_env="production", admin_token="short", _env_file=None)


def test_bot_flow(client, db, monkeypatch):
    """Код привязки → чат → настройки → отбор уведомлений."""
    from backend.app.services import messages
    from bot import main as bot
    from bot import service

    assert client.post("/api/bot/link").status_code == 409
    db.add(Setting(key="bot_heartbeat", value={"at": utcnow().isoformat(), "username": "demo_bot"}))
    db.commit()
    code = client.post("/api/bot/link").json()["command"].split()[1]
    assert db.scalar(select(LinkCode.code_hash)) != code  # в базе только хеш
    assert not bot.redeem("wrong", 5) and bot.redeem(code, 5_000_000_000)
    assert not bot.redeem(code, 6)
    db.add(Notification(event="stars", giveaway_id=demo_giveaway(db).id, created_at=utcnow() + timedelta(seconds=1)))
    db.commit()
    out = service.collect()
    assert len(out) == 1
    text = out[0][2]
    for part in ("DEMO", "500 Stars", "Победителей: 5", "Завершение:", "Источник:", "Оригинал: https://"):
        assert part in text
    service._mark(out[0][0], out[0][1], "sent")
    assert service.collect() == []
    ev = {**messages.DEFAULT_EVENTS, "stars": False}
    assert client.patch("/api/bot/chats/5000000000", json={"enabled": True, "events": ev}).status_code == 200
    db.expire_all()
    assert db.scalar(select(BotChat)).events["stars"] is False
    assert not messages.wants(ev, "stars", False)
    assert messages.wants(ev, "results", True) and not messages.wants(ev, "results", False)
    assert client.delete("/api/bot/chats/5000000000").status_code == 204


def test_log_redaction():
    import logging

    from backend.app.logs import Redact
    r = logging.LogRecord("x", 20, "", 0, "url bot123456789:%s", ("A" * 35,), None)
    Redact().filter(r)
    assert "AAAA" not in r.getMessage()
