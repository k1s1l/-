"""Публичная веб-версия Telegram (t.me/s/…): только открытые каналы, без входа в аккаунт."""
import html
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime

from selectolax.lexbor import LexborHTMLParser as HTMLParser
from selectolax.lexbor import LexborNode as Node

from ..analysis.analyze import RawPost, tg_name
from . import http


@dataclass
class ChannelPage:
    handle: str
    title: str = ""
    description: str = ""
    avatar_url: str | None = None
    subscribers: int | None = None
    verified: bool = False
    posts: list[RawPost] = field(default_factory=list)


def parse_count(s: str) -> int | None:
    m = re.search(r"([\d.,\s]+)\s*([KMkm]?)", s or "")
    if not m or not re.search(r"\d", m[1]):
        return None
    if m[2]:
        return int(float(m[1].replace(",", ".").replace(" ", "")) * (1000 if m[2] in "Kk" else 1_000_000))
    return int(re.sub(r"\D", "", m[1]))


def node_text(node: Node) -> str:
    raw = re.sub(r"<br\s*/?>", "\n", node.html or "")
    return html.unescape(re.sub(r"<[^>]+>", "", raw)).strip()


def _bg(node: Node | None) -> str | None:
    m = re.search(r"url\('([^']+)'\)", (node.attributes.get("style") or "") if node else "")
    return m[1] if m and "telegram.org/img/emoji" not in m[1] else None


def parse_message(msg: Node) -> RawPost | None:
    if "service_message" in (msg.attributes.get("class") or ""):
        return None
    ref = msg.attributes.get("data-post")
    body = [n for n in msg.css(".js-message_text") if "js-message_reply_text" not in (n.attributes.get("class") or "")]
    dt = msg.css_first(".tgme_widget_message_date time") or msg.css_first("time.time") or msg.css_first("time[datetime]")
    if not ref or not dt or not (when := dt.attributes.get("datetime")):
        return None
    handle, _, num = ref.partition("/")
    links = []
    for a in body[-1].css("a[href]") if body else []:
        href = html.unescape(a.attributes.get("href") or "")
        if href.startswith("http"):
            links.append((a.text().strip(), href))
    for a in msg.css("a.tgme_widget_message_inline_button[href]"):
        links.append(("", html.unescape(a.attributes.get("href") or "")))
    fwd = msg.css_first("a.tgme_widget_message_forwarded_from_name[href]")
    reply = msg.css_first("a.tgme_widget_message_reply[href]")
    meta = msg.css_first(".tgme_widget_message_meta")
    views = msg.css_first(".tgme_widget_message_views")
    image = _bg(msg.css_first(".tgme_widget_message_photo_wrap")) or _bg(msg.css_first(".tgme_widget_message_video_thumb"))
    return RawPost(
        kind="telegram", handle=handle, url=f"https://t.me/{handle}/{num}", text=node_text(body[-1]) if body else "",
        published_at=datetime.fromisoformat(when).astimezone(UTC), links=links,
        buttons=[b.text().strip() for b in msg.css(".tgme_widget_message_inline_button_text")],
        image_url=image, views=parse_count(views.text()) if views else None, edited="edited" in (meta.text() if meta else ""),
        reply_to=reply.attributes.get("href") if reply else None, forwarded_from=fwd.attributes.get("href") if fwd else None,
    )


def parse_channel(page: str, handle: str) -> ChannelPage:
    t = HTMLParser(page)
    if not t.css_first(".tgme_channel_info, .tgme_header_info"):
        raise http.SourceGone(f"@{handle}: публичной ленты нет")
    ch = ChannelPage(handle)
    if n := t.css_first(".tgme_channel_info_header_title, .tgme_header_title"):
        ch.title = n.text().strip()
    if n := t.css_first(".tgme_channel_info_description"):
        ch.description = node_text(n)
    if n := t.css_first(".tgme_page_photo_image img, .tgme_channel_info_header img"):
        ch.avatar_url = n.attributes.get("src")
    ch.verified = t.css_first(".tgme_header_labels .verified-icon, .tgme_channel_info_header_labels .verified-icon") is not None
    if n := t.css_first(".tgme_header_counter"):
        ch.subscribers = parse_count(n.text())
    ch.posts = [p for m in t.css(".tgme_widget_message[data-post]") if (p := parse_message(m))]
    return ch


def fetch_channel(handle: str, query: str | None = None, before: int | None = None) -> ChannelPage:
    params = {k: v for k, v in (("q", query), ("before", before)) if v}
    r = http.get(f"https://t.me/s/{handle}", params=params)
    return parse_channel(r.text, handle)


def fetch_post(url: str) -> RawPost | None:
    """None — публикация удалена."""
    r = http.get(url, params={"embed": "1", "mode": "tme"})
    t = HTMLParser(r.text)
    if msg := t.css_first(".tgme_widget_message[data-post]"):
        return parse_message(msg)
    if t.css_first(".tgme_widget_message_error"):
        return None
    raise http.SourceError("t.me: неожиданный ответ при проверке публикации")


def first_post_at(handle: str) -> datetime | None:
    for before in (20, 300):
        posts = [p for p in fetch_channel(handle, before=before).posts if int(p.url.rsplit("/", 1)[1]) < before]
        if posts:
            return min(p.published_at for p in posts)
    return None


def related_channels(post: RawPost) -> set[str]:
    """Каналы, на которые ссылается конкурс: соорганизаторы и первоисточник."""
    urls = [u for _, u in post.links] + ([post.forwarded_from] if post.forwarded_from else [])
    names = {n for u in urls if (n := tg_name(u))} | set(re.findall(r"(?<![\w@./])@([A-Za-z]\w{3,31})", post.text))
    return {n.lower() for n in names if not n.startswith(("+", "joinchat")) and not n.lower().endswith("bot") and n.lower() != post.handle.lower()}


# --- каталоги с полнотекстовым поиском каналов ---------------------------------------------------

def search_tgramsearch(query: str, limit: int = 12) -> list[str]:
    r = http.get("https://tgramsearch.com/search", params={"query": query})
    out = []
    joins = list(dict.fromkeys(re.findall(r'class="tg-channel__link"[^>]*><a href="(/join/\d+)"', r.text)))
    for path in joins[:limit]:
        try:
            page = http.get(f"https://tgramsearch.com{path}").text
        except http.SourceError:
            continue
        if m := re.search(r"tg://resolve\?domain=(\w{4,32})\"", page):
            out.append(m[1].lower())
    return [h for h in out if not h.endswith("bot")]


def search_lyzem(query: str) -> list[str]:
    r = http.get("https://lyzem.com/search", params={"q": query, "f": "channels"})
    names = re.findall(r'href="https://t\.me/(\w{4,32})(?:/\d+)?"', r.text)
    return [n for n in dict.fromkeys(n.lower() for n in names) if not n.endswith("bot") and n not in ("lyzemcom",)]
