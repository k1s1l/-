"""Рассылка: берёт события из базы и отправляет их в привязанные чаты."""
import asyncio
import logging
from datetime import timedelta

from aiogram import Bot
from aiogram.exceptions import TelegramForbiddenError, TelegramNetworkError, TelegramRetryAfter, TelegramServerError
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, LinkPreviewOptions
from sqlalchemy import select

from backend.app.config import get_settings
from backend.app.db import session_scope
from backend.app.models import BotChat, Delivery, Favorite, Notification, Setting, utcnow
from backend.app.services import messages

log = logging.getLogger("hunter.bot")
FRESH = timedelta(hours=6)  # старые события после простоя не рассылаем
PER_TICK = 15


def collect() -> list[tuple[int, int, str, str]]:
    """(notification_id, chat_id, текст, ссылка) для всего, что ещё не отправлено."""
    out = []
    with session_scope() as s:
        chats = s.scalars(select(BotChat).where(BotChat.enabled)).all()
        if not chats:
            return []
        favs = set(s.scalars(select(Favorite.giveaway_id)))
        for c in chats:
            done = select(Delivery.notification_id).where(Delivery.chat_id == c.chat_id)
            q = select(Notification).where(Notification.created_at > max(c.linked_at, utcnow() - FRESH), Notification.id.not_in(done)).order_by(Notification.id)
            n_chat = 0
            for n in s.scalars(q):
                if messages.wants(c.events, n.event, n.giveaway_id in favs):
                    out.append((n.id, c.chat_id, messages.render(n), n.giveaway.url, n.giveaway_id))
                    n_chat += 1
                    if n_chat >= PER_TICK:
                        break
    return out


def _mark(nid: int, chat: int, status: str, error: str | None = None) -> None:
    with session_scope() as s:
        s.add(Delivery(notification_id=nid, chat_id=chat, status=status, error=error))


def _disable(chat: int) -> None:
    with session_scope() as s:
        if c := s.get(BotChat, chat):
            c.enabled = False


async def deliver(bot: Bot) -> int:
    sent, site = 0, get_settings().public_url.rstrip("/")
    for nid, chat, text, url, gid in await asyncio.to_thread(collect):
        row = [InlineKeyboardButton(text="Открыть оригинал", url=url)]
        if site.startswith("https://"):  # адреса localhost Telegram в кнопках не принимает
            row.append(InlineKeyboardButton(text="Подробнее", url=f"{site}/giveaways/{gid}"))
        kb = InlineKeyboardMarkup(inline_keyboard=[row])
        try:
            await bot.send_message(chat, text, parse_mode="HTML", reply_markup=kb, link_preview_options=LinkPreviewOptions(is_disabled=True))
        except TelegramRetryAfter as e:
            log.warning("Telegram просит подождать %s с", e.retry_after)
            await asyncio.sleep(e.retry_after)
            break  # событие не помечено, уйдёт в следующий проход
        except (TelegramNetworkError, TelegramServerError) as e:
            log.warning("Сеть: %s", type(e).__name__)
            break
        except TelegramForbiddenError:
            await asyncio.to_thread(_disable, chat)  # бота заблокировали
            await asyncio.to_thread(_mark, nid, chat, "failed", "Бот заблокирован")
            break
        except Exception as e:
            log.exception("Уведомление %s", nid)
            await asyncio.to_thread(_mark, nid, chat, "failed", type(e).__name__)
            continue
        await asyncio.to_thread(_mark, nid, chat, "sent")
        sent += 1
        await asyncio.sleep(1.1)  # лимит Telegram: одно сообщение в секунду на чат
    return sent


def heartbeat(username: str) -> None:
    with session_scope() as s:
        row = s.get(Setting, "bot_heartbeat") or Setting(key="bot_heartbeat", value={})
        row.value = {"at": utcnow().isoformat(), "username": username}
        s.add(row)


async def loop(bot: Bot, username: str) -> None:
    while True:
        try:
            await asyncio.to_thread(heartbeat, username)
            await deliver(bot)
        except Exception:
            log.exception("Сбой рассылки")
        await asyncio.sleep(5)
