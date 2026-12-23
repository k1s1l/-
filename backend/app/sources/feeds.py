"""Остальные источники. Каждый возвращает RawPost; ключи нужны только там, где иначе доступ закрыт."""
import base64
import re
import threading
import time
import xml.etree.ElementTree as ET
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from html import unescape

from ..analysis.analyze import RawPost
from ..analysis.prizes import Prize
from ..config import get_settings
from . import http


def strip_html(s: str) -> str:
    s = re.sub(r"(?i)<br\s*/?>|</p>|</li>|</h\d>|</div>", "\n", s or "")
    s = unescape(re.sub(r"<[^>]+>", "", s))
    return re.sub(r"\n\s*\n+", "\n\n", s).strip()


def html_links(s: str) -> list[tuple[str, str]]:
    return [(strip_html(t), unescape(u)) for u, t in re.findall(r'(?is)<a\s[^>]*href="(https?://[^"]+)"[^>]*>(.*?)</a>', s or "")]


def _iso(s: str) -> datetime:
    d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    return (d if d.tzinfo else d.replace(tzinfo=UTC)).astimezone(UTC)


# --- Mastodon: публичная лента хэштега -----------------------------------------------------------

def mastodon(handle: str, query: str | None = None) -> list[RawPost]:
    tag = re.sub(r"\W", "", query) if query else handle
    out = []
    for s in http.get(f"https://mastodon.social/api/v1/timelines/tag/{tag}", params={"limit": 40}).json():
        if s.get("sensitive") or s.get("language") not in ("ru", "uk", "en", None):
            continue
        acc = s["account"]
        img = next((m.get("preview_url") for m in s.get("media_attachments", []) if m.get("type") == "image"), None)
        text = strip_html(s["content"])
        if re.search(r"(?i)#(?:ebook|book|kindle)", text) and not re.search(r"(?i)giveaway|win", re.sub(r"#\w+", "", text)):
            continue
        out.append(RawPost(
            "mastodon", acc["acct"].lower(), s.get("url") or s["uri"], text, _iso(s["created_at"]), author=acc.get("display_name") or acc["acct"],
            links=html_links(s["content"]), image_url=img, edited=bool(s.get("edited_at")), language=s.get("language"),
            structured={}, views=None,
        ))
    return out


# --- Lemmy: открытый API поиска ------------------------------------------------------------------

def lemmy(handle: str, query: str | None = None) -> list[RawPost]:
    q = query or handle
    r = http.get("https://lemmy.world/api/v3/search", params={"q": q, "type_": "Posts", "sort": "New", "limit": 40})
    out = []
    for p in r.json().get("posts", []):
        post, comm = p["post"], p["community"]
        if post.get("nsfw") or post.get("deleted") or post.get("removed"):
            continue
        body = strip_html(post.get("body") or "")
        out.append(RawPost(
            "lemmy", comm["name"].lower(), post["ap_id"], f"{post['name']}\n{body}", _iso(post["published"]), title=post["name"],
            author=comm.get("title") or comm["name"], links=[("", post["url"])] if post.get("url") else [], image_url=post.get("thumbnail_url"),
        ))
    return out


# --- GamerPower: документированный API раздач игр -------------------------------------------------

def gamerpower(handle: str, query: str | None = None) -> list[RawPost]:
    out = []
    for g in http.get("https://www.gamerpower.com/api/giveaways").json():
        try:
            ends = datetime.fromisoformat(g["end_date"]).replace(tzinfo=UTC) if g.get("end_date") not in (None, "N/A", "") else None
        except ValueError:
            ends = None
        worth = re.search(r"\$([\d.]+)", g.get("worth") or "")
        name = re.sub(r"\s*Giveaway\s*$", "", g["title"])
        prizes = [Prize("other", name[:180])]
        if worth:
            prizes[0].amount, prizes[0].unit = float(worth[1]), "USD"
        out.append(RawPost(
            "gamerpower", "gamerpower", g["gamerpower_url"], f"{g['description']}\n\n{g['instructions']}", _iso(g["published_date"]), title=g["title"],
            author="GamerPower", image_url=g.get("image"), language="en",
            structured={
                "prizes": prizes, "winners": None, "ends_at": ends, "ends_raw": g.get("end_date") if ends else None, "topic": "games",
                "conditions": [re.sub(r"^\d+[.)]\s*", "", ln).strip() for ln in strip_html(g["instructions"]).splitlines() if ln.strip()][:12],
                "method": "Без розыгрыша: приз получает каждый, пока раздача открыта",
            },
        ))
    return out


# --- RSS сайтов с конкурсами ----------------------------------------------------------------------

def rss(handle: str, query: str | None = None) -> list[RawPost]:
    body = http.get(f"https://{handle}").content
    if b"<!DOCTYPE" in body[:2000].upper() and b"<!ENTITY" in body.upper():
        raise http.SourceError("RSS: недопустимый XML")
    try:
        root = ET.fromstring(body)
    except ET.ParseError as e:
        raise http.SourceError(f"RSS: {e}") from e
    site = handle.split("/")[0].removeprefix("www.")
    ns = "{http://purl.org/rss/1.0/modules/content/}encoded"
    out = []
    for it in root.iter("item"):
        link, title, date = it.findtext("link"), it.findtext("title"), it.findtext("pubDate")
        if not (link and title and date):
            continue
        raw = it.findtext(ns) or it.findtext("description") or ""
        img = re.search(r'<img[^>]+src="(https?://[^"]+)"', raw)
        out.append(RawPost(
            "rss", site, link.strip(), f"{unescape(title)}\n{strip_html(raw)[:6000]}", parsedate_to_datetime(date).astimezone(UTC), title=unescape(title).strip(),
            author=root.findtext("channel/title") or site, links=html_links(raw)[:40], image_url=img[1] if img else None,
        ))
    return out


# --- Reddit: официальный OAuth API ----------------------------------------------------------------

_reddit: dict = {"token": "", "exp": 0.0}
_reddit_lock = threading.Lock()


def _reddit_token() -> str:
    s = get_settings()
    with _reddit_lock:
        if _reddit["exp"] < time.time() + 60:
            basic = base64.b64encode(f"{s.reddit_client_id}:{s.reddit_client_secret}".encode()).decode()
            r = http.request("POST", "https://www.reddit.com/api/v1/access_token", data={"grant_type": "client_credentials"}, headers={"Authorization": f"Basic {basic}"})
            d = r.json()
            _reddit.update(token=d["access_token"], exp=time.time() + d.get("expires_in", 3600))
        return _reddit["token"]


def reddit(handle: str, query: str | None = None) -> list[RawPost]:
    url, params = f"https://oauth.reddit.com/r/{handle}/new", {"limit": 50, "raw_json": 1}
    if query:
        url, params = "https://oauth.reddit.com/search", {"q": f"{query} (giveaway OR розыгрыш)", "sort": "new", "t": "month", "limit": 50, "raw_json": 1}
    r = http.get(url, params=params, headers={"Authorization": f"Bearer {_reddit_token()}"})
    out = []
    for c in r.json()["data"]["children"]:
        p = c["data"]
        if p.get("over_18") or p.get("removed_by_category"):
            continue
        img = (p.get("preview", {}).get("images") or [{}])[0].get("source", {}).get("url")
        out.append(RawPost(
            "reddit", p["subreddit"].lower(), f"https://www.reddit.com{p['permalink']}", f"{p['title']}\n{p.get('selftext', '')}",
            datetime.fromtimestamp(p["created_utc"], UTC), title=p["title"], author=f"r/{p['subreddit']}", links=[("", p["url"])], image_url=img,
            edited=bool(p.get("edited")),
        ))
    return out


# --- YouTube Data API v3 --------------------------------------------------------------------------

def youtube(handle: str, query: str | None = None) -> list[RawPost]:
    key, api = get_settings().youtube_api_key, "https://www.googleapis.com/youtube/v3"
    found = http.get(f"{api}/search", params={"key": key, "part": "id", "type": "video", "order": "date", "maxResults": 25, "q": query or handle}).json()
    ids = [i["id"]["videoId"] for i in found.get("items", [])]
    if not ids:
        return []
    out = []
    for v in http.get(f"{api}/videos", params={"key": key, "part": "snippet,statistics", "id": ",".join(ids)}).json().get("items", []):
        s = v["snippet"]
        out.append(RawPost(
            "youtube", s["channelId"], f"https://www.youtube.com/watch?v={v['id']}", f"{s['title']}\n{s['description']}", _iso(s["publishedAt"]), title=s["title"],
            author=s["channelTitle"], links=[("", u) for u in re.findall(r"https?://\S+", s["description"])][:40],
            image_url=s["thumbnails"].get("medium", {}).get("url"), views=int(v.get("statistics", {}).get("viewCount", 0)),
        ))
    return out


# --- TikTok: официальный oEmbed; адреса роликов дают поиск Brave и ссылки из других источников ----

TIKTOK_URL = re.compile(r"https?://(?:www\.)?tiktok\.com/@([\w.]+)/video/(\d+)")


def tiktok_video(url: str) -> RawPost | None:
    m = TIKTOK_URL.match(url)
    if not m:
        return None
    clean = f"https://www.tiktok.com/@{m[1]}/video/{m[2]}"
    d = http.get("https://www.tiktok.com/oembed", params={"url": clean}).json()
    # старшие 32 бита идентификатора — время публикации
    ts = int(m[2]) >> 32
    return RawPost("tiktok", m[1].lower(), clean, d.get("title") or "", datetime.fromtimestamp(ts, UTC), author=d.get("author_name") or m[1], image_url=d.get("thumbnail_url"))


def brave(q: str, count: int = 20) -> list[dict]:
    r = http.get("https://api.search.brave.com/res/v1/web/search", params={"q": q, "count": count, "freshness": "pm"},
                 headers={"X-Subscription-Token": get_settings().brave_api_key, "Accept": "application/json"})
    return r.json().get("web", {}).get("results", [])


def tiktok(handle: str, query: str | None = None) -> list[RawPost]:
    urls = dict.fromkeys(m[0] for r in brave(f"site:tiktok.com {query or handle}") if (m := TIKTOK_URL.match(r["url"])))
    out = []
    for u in urls:
        try:
            if p := tiktok_video(u):
                out.append(p)
        except http.SourceError:
            continue
    return out


@dataclass(frozen=True)
class FeedType:
    label: str
    fetch: Callable[..., list[RawPost]] | None
    default_minutes: int
    min_minutes: int
    needs: tuple[str, ...] = ()
    search: bool = False
    note: str = ""


FEEDS: dict[str, FeedType] = {
    "telegram": FeedType("Telegram", None, 30, 5, note="Публичная веб-версия каналов t.me/s, без входа в аккаунт"),
    "tgcatalog": FeedType("Каталоги Telegram", None, 360, 120, note="tgramsearch.com и lyzem.com: поиск новых каналов по запросам"),
    "tiktok": FeedType("TikTok", tiktok, 360, 60, ("brave_api_key",), True, "Ролики находит Brave Search, описание даёт официальный oEmbed. Ссылки на TikTok из Telegram-постов проверяются и без ключа"),
    "reddit": FeedType("Reddit", reddit, 30, 5, ("reddit_client_id", "reddit_client_secret"), True, "Официальный OAuth API"),
    "youtube": FeedType("YouTube", youtube, 720, 120, ("youtube_api_key",), True, "YouTube Data API v3; поиск расходует 100 единиц квоты из 10 000 в сутки"),
    "mastodon": FeedType("Mastodon", mastodon, 30, 10, note="Публичные ленты хэштегов"),
    "lemmy": FeedType("Lemmy", lemmy, 60, 30, search=True, note="Открытый API поиска"),
    "gamerpower": FeedType("GamerPower", gamerpower, 60, 30, note="Документированный API раздач игр"),
    "rss": FeedType("Сайты с конкурсами", rss, 60, 15, note="RSS-ленты"),
}


def is_configured(kind: str) -> bool:
    s = get_settings()
    return all(getattr(s, k) for k in FEEDS[kind].needs)
