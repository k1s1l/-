"""Курсы только для сортировки по размеру фонда. В интерфейсе такие суммы помечены «≈»."""
import logging

from sqlalchemy.orm import Session

from ..analysis.prizes import Prize
from ..models import Setting
from ..sources import http

log = logging.getLogger("hunter.rates")
# $0.013 — ставка, по которой Telegram выплачивает Stars авторам. Остальное — запас на случай, если курсы ещё не загружены
FALLBACK = {"XTR": 0.013, "USD": 1.0}


def get_rates(s: Session) -> dict[str, float]:
    row = s.get(Setting, "rates")
    return {**FALLBACK, **(row.value if row else {})}


def refresh(s: Session) -> None:
    rates: dict[str, float] = {}
    try:
        d = http.get("https://open.er-api.com/v6/latest/USD").json()["rates"]
        rates |= {c: 1 / d[c] for c in ("RUB", "UAH", "EUR", "TRY") if d.get(c)}
    except (http.SourceError, KeyError, ValueError) as e:
        log.warning("Курсы валют не обновлены: %s", e)
    try:
        d = http.get("https://api.coingecko.com/api/v3/simple/price", params={"ids": "the-open-network,bitcoin,ethereum", "vs_currencies": "usd"}).json()
        rates |= {k: d[i]["usd"] for k, i in (("TON", "the-open-network"), ("BTC", "bitcoin"), ("ETH", "ethereum")) if i in d}
    except (http.SourceError, KeyError, ValueError) as e:
        log.warning("Курсы криптовалют не обновлены: %s", e)
    if rates:
        row = s.get(Setting, "rates") or Setting(key="rates", value={})
        row.value = {**row.value, **rates}
        s.add(row)


def estimate_usd(prizes: list[Prize], rates: dict[str, float]) -> float | None:
    """Сумма только тех призов, у которых есть и количество, и курс. NFT и вещи не оцениваем."""
    vals = [p.amount * rates[p.unit] for p in prizes if p.amount and p.unit in rates]
    return round(sum(vals), 2) if vals else None
