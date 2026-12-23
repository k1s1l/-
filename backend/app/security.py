"""Вход по токену владельца, проверка Origin, ограничение частоты, защитные заголовки."""
import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque
from urllib.parse import urlsplit

from fastapi import Depends, HTTPException, Request
from starlette.responses import JSONResponse

from .config import get_settings

COOKIE = "gh_session"
SESSION_TTL = 30 * 86400


def _sign(exp: int) -> str:
    # ключ подписи выводится из токена: сменили токен — все сессии погасли
    return hmac.new(get_settings().admin_token.encode(), f"session:{exp}".encode(), hashlib.sha256).hexdigest()


def make_session() -> str:
    exp = int(time.time()) + SESSION_TTL
    return f"{exp}.{_sign(exp)}"


def valid_session(value: str | None) -> bool:
    exp, _, sig = (value or "").partition(".")
    return exp.isdigit() and int(exp) > time.time() and hmac.compare_digest(sig, _sign(int(exp)))


def check_token(token: str) -> bool:
    return hmac.compare_digest(token.encode(), get_settings().admin_token.encode())


def is_authenticated(request: Request) -> bool:
    s = get_settings()
    if not s.admin_token:
        return True  # только разработка: production без токена не запустится
    auth = request.headers.get("authorization", "")
    return (auth.startswith("Bearer ") and check_token(auth[7:])) or valid_session(request.cookies.get(COOKIE))


def require_auth(request: Request) -> None:
    if not is_authenticated(request):
        raise HTTPException(401, "Нужен вход")


Auth = Depends(require_auth)


class RateLimiter:
    def __init__(self) -> None:
        self.hits: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key: str, limit: int, window: float = 60.0) -> bool:
        now = time.monotonic()
        with self.lock:
            if len(self.hits) > 10_000:
                self.hits = defaultdict(deque, {k: v for k, v in self.hits.items() if v and now - v[-1] < window})
            q = self.hits[key]
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True


limiter = RateLimiter()
STRICT = {"/api/auth/login": 10, "/api/scan": 6, "/api/bot/test": 6, "/api/bot/link": 10}
CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"


def _same_origin(request: Request) -> bool:
    origin = request.headers.get("origin")
    if not origin:
        return True  # не браузер: защищает токен, а cookie SameSite=Strict
    allowed = {o.strip() for o in get_settings().cors_origins.split(",") if o.strip()}
    return origin in allowed or urlsplit(origin).netloc == request.headers.get("host")


async def guard(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api/"):
        ip = request.client.host if request.client else "?"
        limit = get_settings().rate_limit_per_minute
        ok = limiter.allow(f"all:{ip}", limit * (4 if path.endswith("/image") or path.endswith("/avatar") else 1))
        if ok and request.method != "GET" and path in STRICT:
            ok = limiter.allow(f"{path}:{ip}", STRICT[path])
        if not ok:
            return JSONResponse({"detail": "Слишком много запросов, подождите минуту"}, 429, headers={"Retry-After": "60"})
        if request.method not in ("GET", "HEAD", "OPTIONS") and not _same_origin(request):
            return JSONResponse({"detail": "Запрос с чужого сайта отклонён"}, 403)
    response = await call_next(request)
    h = response.headers
    h["X-Content-Type-Options"] = "nosniff"
    h["Referrer-Policy"] = "no-referrer"
    h["X-Frame-Options"] = "DENY"
    if not path.startswith(("/api/docs", "/api/openapi")):
        h["Content-Security-Policy"] = CSP
    return response


def new_link_code() -> tuple[str, str]:
    code = secrets.token_urlsafe(18)
    return code, hash_code(code)


def hash_code(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()
