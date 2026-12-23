"""Прокси картинок: браузер пользователя не ходит на чужие серверы, ссылки не протухают."""
import hashlib
from urllib.parse import urlsplit

from fastapi import HTTPException
from fastapi.responses import FileResponse, Response

from ..config import get_settings
from ..sources import http

# только известные CDN источников — произвольный адрес запросить нельзя (защита от SSRF)
HOSTS = (
    "telesco.pe", "telegram.org", "telegram-cdn.org", "tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "redd.it", "redditmedia.com",
    "ytimg.com", "gamerpower.com", "mastodon.social", "mstdn.social", "lemmy.world", "sweetiessweeps.com",
)
TYPES = {b"\xff\xd8\xff": "image/jpeg", b"\x89PNG": "image/png", b"GIF8": "image/gif", b"RIFF": "image/webp"}
CACHE = {"Cache-Control": "private, max-age=604800"}


def _allowed(url: str) -> bool:
    p = urlsplit(url)
    host = (p.hostname or "").lower()
    return p.scheme == "https" and p.port in (None, 443) and any(host == h or host.endswith("." + h) for h in HOSTS)


def _mime(data: bytes) -> str | None:
    return next((t for sig, t in TYPES.items() if data.startswith(sig)), None)


def serve(url: str | None) -> Response:
    if url and url.startswith("//"):
        url = "https:" + url
    if not url or not _allowed(url):
        raise HTTPException(404, "Изображения нет")
    folder = get_settings().data_dir / "images"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / hashlib.sha256(url.encode()).hexdigest()
    if path.exists():
        with path.open("rb") as f:
            return FileResponse(path, media_type=_mime(f.read(8)), headers=CACHE)
    try:
        r = http.get(url, retries=0, follow_redirects=False)
    except http.SourceError as e:
        raise HTTPException(404, "Изображение недоступно") from e
    mime = _mime(r.content)
    if not mime:
        raise HTTPException(404, "Это не изображение")
    path.write_bytes(r.content)
    return Response(r.content, media_type=mime, headers=CACHE)
