"""Общий HTTP-клиент: пауза между запросами к каждому хосту, повторы, лимит размера ответа."""
import logging
import threading
import time
from urllib.parse import urlsplit

import httpx

from ..config import get_settings

log = logging.getLogger("hunter.http")

# минимальный интервал между запросами к хосту, секунды
HOST_DELAY = {"cdn4.telesco.pe": 0.02, "cdn1.telesco.pe": 0.02, "cdn5.telesco.pe": 0.02, "www.gamerpower.com": 0.1, "t.me": 0.4, "tgramsearch.com": 2.0, "lyzem.com": 2.0, "lemmy.world": 5.0, "oauth.reddit.com": 1.0, "api.search.brave.com": 1.1}
MAX_BYTES = 6_000_000


class SourceError(Exception):
    """Временная ошибка источника."""


class SourceGone(SourceError):
    """Источник закрыт, удалён или не имеет публичной ленты."""


class RateLimited(SourceError):
    def __init__(self, seconds: int):
        super().__init__(f"Источник просит подождать {seconds} с")
        self.seconds = seconds


_next: dict[str, float] = {}
_lock = threading.Lock()
_client: httpx.Client | None = None


def client() -> httpx.Client:
    global _client
    with _lock:
        if _client is None:
            _client = httpx.Client(
                headers={"User-Agent": get_settings().user_agent, "Accept-Language": "ru,uk;q=0.9,en;q=0.8"},
                timeout=httpx.Timeout(25, connect=12), follow_redirects=True, limits=httpx.Limits(max_connections=20),
            )
        return _client


def _throttle(host: str) -> None:
    delay = HOST_DELAY.get(host, 1.0)
    with _lock:
        now = time.monotonic()
        at = max(now, _next.get(host, 0.0))
        _next[host] = at + delay
    if at > now:
        time.sleep(at - now)


def request(method: str, url: str, *, retries: int = 2, **kw) -> httpx.Response:
    host = urlsplit(url).hostname or ""
    last: Exception | None = None
    for attempt in range(retries + 1):
        _throttle(host)
        try:
            with client().stream(method, url, **kw) as r:
                body = bytearray()
                for chunk in r.iter_bytes():
                    body += chunk
                    if len(body) > MAX_BYTES:
                        raise SourceError(f"{host}: слишком большой ответ")
                r._content = bytes(body)
            if r.status_code == 429:
                ra = r.headers.get("retry-after", "")
                raise RateLimited(min(int(ra), 3600) if ra.isdigit() else 120)
            if r.status_code >= 500:
                last = SourceError(f"{host}: HTTP {r.status_code}")
            elif r.status_code in (401, 403):
                raise SourceError(f"{host}: доступ запрещён (HTTP {r.status_code})")
            elif r.status_code == 404:
                raise SourceGone(f"{host}: не найдено (HTTP 404)")
            elif r.status_code >= 400:
                raise SourceError(f"{host}: HTTP {r.status_code}")
            else:
                return r
        except httpx.HTTPError as e:
            last = SourceError(f"{host}: {type(e).__name__}")
        time.sleep(1.5 * (attempt + 1))
    raise last or SourceError(host)


def get(url: str, **kw) -> httpx.Response:
    return request("GET", url, **kw)
