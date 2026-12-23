import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from backend.app.analysis.analyze import analyze
from backend.app.services import images
from backend.app.sources import feeds, http, telegram

HTML = (Path(__file__).parent / "fixtures" / "channel.html").read_text("utf-8")


def fake(monkeypatch, body, **attrs):
    text = body if isinstance(body, str) else json.dumps(body)
    r = SimpleNamespace(text=text, content=text.encode(), json=lambda: json.loads(text), **attrs)
    monkeypatch.setattr(http, "get", lambda url, **k: r)


def test_telegram_channel():
    ch = telegram.parse_channel(HTML, "demochan")
    assert (ch.title, ch.subscribers, ch.verified, ch.description) == ("DEMO канал", 12500, True, "Описание\nканала")
    assert len(ch.posts) == 1  # служебное «pinned» пропущено
    p = ch.posts[0]
    assert p.text.startswith("🎁 Розыгрыш 100 звёзд\nУсловия: подписаться на Партнёр & друзей")
    assert (p.views, p.edited, p.reply_to, p.buttons) == (1200, True, "https://t.me/DemoChan/9", ["Участвовать (5)"])
    assert p.image_url == "https://cdn4.telesco.pe/file/abc.jpg"
    assert analyze(p).required_subs == ["@partner_chan"]
    assert telegram.related_channels(p) == {"partner_chan"}


def test_closed_channel_and_deleted_post(monkeypatch):
    with pytest.raises(http.SourceGone):
        telegram.parse_channel("<html><body>contact</body></html>", "x")
    fake(monkeypatch, '<div class="tgme_widget_message_error">Post not found</div>')
    assert telegram.fetch_post("https://t.me/x/1") is None
    fake(monkeypatch, "<html>captcha</html>")
    with pytest.raises(http.SourceError):  # непонятный ответ — не повод считать пост удалённым
        telegram.fetch_post("https://t.me/x/1")


def test_gamerpower(monkeypatch):
    fake(monkeypatch, [{"title": "Game X Giveaway", "worth": "$6.99", "image": "https://www.gamerpower.com/x.jpg", "description": "d", "instructions": "1. Open\r\n2. Claim", "published_date": "2026-12-23 11:04:56", "end_date": "N/A", "gamerpower_url": "https://www.gamerpower.com/x"}])
    a = analyze(feeds.gamerpower("all")[0])
    assert (a.prize_text, a.ends_at, a.winners_count, a.conditions) == ("Game X", None, None, ["Open", "Claim"])


def test_tiktok_oembed(monkeypatch):
    fake(monkeypatch, {"title": "Розыгрыш 100 звёзд! Условия: подпишись", "author_name": "Автор", "thumbnail_url": "https://p16.tiktokcdn.com/x"})
    p = feeds.tiktok_video("https://www.tiktok.com/@user/video/6718335390845095173?x=1")
    assert p.url == "https://www.tiktok.com/@user/video/6718335390845095173" and p.published_at.year == 2019
    assert feeds.tiktok_video("https://evil.example/@u/video/1") is None


def test_rss_rejects_entities(monkeypatch):
    fake(monkeypatch, '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><rss/>')
    with pytest.raises(http.SourceError):
        feeds.rss("example.com/feed")


@pytest.mark.parametrize("url", ["http://cdn4.telesco.pe/a", "https://169.254.169.254/latest", "https://telesco.pe.evil.com/a", "https://telesco.pe:8080/a", "file:///etc/passwd", "https://user@evil.com/telesco.pe"])
def test_image_proxy_blocks_foreign_hosts(url):
    assert not images._allowed(url)


def test_image_proxy_allows_cdn():
    assert images._allowed("https://cdn4.telesco.pe/file/x.jpg")
