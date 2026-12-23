"""Тексты уведомлений. Один формат для бота и для ленты в приложении."""
from datetime import timedelta, timezone
from html import escape

from ..analysis.risk import VERDICTS
from ..models import Giveaway, Notification

EVENTS = {
    "new": "Новый конкурс",
    "stars": "Новый розыгрыш Stars",
    "nft": "Новый розыгрыш NFT",
    "ending": "Скоро заканчивается",
    "changed": "Изменились условия",
    "results": "Объявлены результаты",
    "danger": "Подозрительный конкурс",
}
ICONS = {"new": "🎁", "stars": "⭐️", "nft": "💎", "ending": "⏳", "changed": "✏️", "results": "🏆", "danger": "⚠️"}
DEFAULT_EVENTS = {"new": False, "stars": True, "nft": True, "ending": True, "changed": True, "results": True, "danger": True, "favorites_only": True}
FIELDS = {"prize": "приз", "winners": "число победителей", "conditions": "условия", "ends_at": "срок", "status": "статус"}
TYPES = {"stars": "Telegram Stars", "gifts": "Telegram Gifts", "nft": "NFT", "ton": "TON", "money": "Деньги", "premium": "Telegram Premium", "other": "Другое"}
MSK = timezone(timedelta(hours=3))


def wants(prefs: dict, event: str, favorite: bool) -> bool:
    p = {**DEFAULT_EVENTS, **(prefs or {})}
    if event in ("ending", "changed", "results") and p["favorites_only"] and not favorite:
        return False
    return bool(p.get(event) or (event in ("stars", "nft") and p["new"]))


def when(g: Giveaway) -> str:
    return g.ends_at.astimezone(MSK).strftime("%d.%m.%Y %H:%M МСК") if g.ends_at else "Неизвестно"


def card(g: Giveaway) -> str:
    kinds = ", ".join(dict.fromkeys(TYPES[p.type] for p in g.prizes)) or TYPES[g.prize_type]
    rows = [
        f"<b>{escape(g.title)}</b>",
        f"Тип приза: {escape(kinds)}",
        f"Приз: {escape(g.prize_text or 'Неизвестно')}",
        f"Победителей: {g.winners_count or 'Неизвестно'}",
        f"Завершение: {when(g)}",
        f"Источник: {escape(g.source.title or g.source.handle)}",
        f"Проверка: {VERDICTS[g.verdict]}",
        f"Оригинал: {escape(g.url)}",
    ]
    return ("DEMO · тестовая запись\n" if g.is_demo else "") + "\n".join(rows)


def render(n: Notification) -> str:
    g = n.giveaway
    head = f"{ICONS[n.event]} <b>{EVENTS[n.event]}</b>"
    if n.event == "changed" and n.detail:
        head += ": " + ", ".join(FIELDS.get(d.strip(), d.strip()) for d in n.detail.split(","))
    body = card(g)
    if n.event == "danger" and g.flags:
        body += "\n\nПричины: " + escape("; ".join(f["label"] for f in g.flags))
    if n.event == "results" and g.results_url and g.results_url != g.url:
        body += f"\nРезультаты: {escape(g.results_url)}"
    return f"{head}\n\n{body}"
