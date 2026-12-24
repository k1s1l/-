"""Telegram-бот: python -m bot.main"""
import asyncio
import logging
import sys
from html import escape

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.session.aiohttp import AiohttpSession
from aiogram.client.telegram import TelegramAPIServer
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.types import BotCommand, CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, LinkPreviewOptions, Message
from sqlalchemy import func, select

from backend.app import logs
from backend.app.config import get_settings
from backend.app.db import session_scope
from backend.app.models import BotChat, Giveaway, GiveawayPrize, LinkCode, utcnow
from backend.app.security import hash_code
from backend.app.services import messages
from backend.app.services import ready as R

from . import service

log = logging.getLogger("hunter.bot")
router = Router()
NO_LINK = "Этот бот личный. Чтобы получать уведомления, откройте Giveaway Hunter → «Уведомления» → «Привязать чат» и отправьте мне команду с кодом."
HELP = "/ready — готовы к участию, с шагами\n/stars — розыгрыши звёзд\n/nft — розыгрыши NFT\n/latest — новые конкурсы\n/ending — скоро закончатся\n/settings — категории уведомлений\n/stop — выключить уведомления"


def linked(chat_id: int) -> bool:
    with session_scope() as s:
        return s.get(BotChat, chat_id) is not None


def redeem(code: str, chat_id: int) -> bool:
    with session_scope() as s:
        row = s.get(LinkCode, hash_code(code))
        if not row or row.expires_at < utcnow():
            return False
        s.delete(row)  # одноразовый
        if c := s.get(BotChat, chat_id):
            c.enabled = True
        else:
            s.add(BotChat(chat_id=chat_id, events=dict(messages.DEFAULT_EVENTS)))
        return True


def pick(prize: str | None, ending: bool = False) -> list[str]:
    G = Giveaway
    q = select(G).where(G.status == "active", G.is_demo.is_(False), G.verdict != "dangerous")
    if prize:
        q = q.where(G.id.in_(select(GiveawayPrize.giveaway_id).where(GiveawayPrize.type == prize)))
    q = q.where(G.ends_at.is_not(None)).order_by(G.ends_at) if ending else q.order_by(G.published_at.desc())
    with session_scope() as s:
        return [messages.card(g) for g in s.scalars(q.limit(5))]


def pick_ready() -> list[str]:
    with session_scope() as s:
        return [
            messages.card(g) + "\n\n<b>Что сделать:</b>\n" + "\n".join(f"{i}. {escape(x['text'])}" for i, x in enumerate(R.steps(g)[:-1], 1))
            for g in R.ready(s)[:5]
        ]


def keyboard(prefs: dict) -> InlineKeyboardMarkup:
    p = {**messages.DEFAULT_EVENTS, **prefs}
    rows = [[InlineKeyboardButton(text=("✅ " if p[k] else "▫️ ") + label, callback_data=f"t:{k}")] for k, label in messages.EVENTS.items()]
    rows.append([InlineKeyboardButton(text=("✅ " if p["favorites_only"] else "▫️ ") + "Сроки и итоги только по избранному", callback_data="t:favorites_only")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def flip(chat_id: int, key: str) -> dict | None:
    with session_scope() as s:
        c = s.get(BotChat, chat_id)
        if not c or key not in messages.DEFAULT_EVENTS:
            return None
        p = {**messages.DEFAULT_EVENTS, **c.events}
        c.events = {**p, key: not p[key]}
        return c.events


@router.message(CommandStart())
async def start(m: Message, command: CommandObject):
    if command.args:
        if await asyncio.to_thread(redeem, command.args.strip(), m.chat.id):
            await m.answer("Готово, чат привязан. Буду присылать новые розыгрыши.\n\n" + HELP)
        else:
            await m.answer("Код не подошёл: он действует 10 минут и только один раз. Создайте новый в разделе «Уведомления».")
    else:
        await m.answer(HELP if await asyncio.to_thread(linked, m.chat.id) else NO_LINK)


@router.message(Command("latest", "stars", "nft", "ending", "ready"))
async def show(m: Message, command: CommandObject):
    if not await asyncio.to_thread(linked, m.chat.id):
        return await m.answer(NO_LINK)
    prize = command.command if command.command in ("stars", "nft") else None
    cards = await (asyncio.to_thread(pick_ready) if command.command == "ready" else asyncio.to_thread(pick, prize, command.command == "ending"))
    text = "\n\n———\n\n".join(cards) if cards else "Сейчас активных конкурсов такого типа нет."
    while len(text) > 4000 and len(cards) > 1:
        cards.pop()
        text = "\n\n———\n\n".join(cards)
    await m.answer(text, parse_mode="HTML", link_preview_options=LinkPreviewOptions(is_disabled=True))


@router.message(Command("settings"))
async def settings(m: Message):
    def prefs():
        with session_scope() as s:
            c = s.get(BotChat, m.chat.id)
            return c and c.events
    p = await asyncio.to_thread(prefs)
    await (m.answer(NO_LINK) if p is None else m.answer("О чём сообщать?", reply_markup=keyboard(p)))


@router.callback_query(F.data.startswith("t:"))
async def toggle(q: CallbackQuery):
    p = await asyncio.to_thread(flip, q.message.chat.id, q.data[2:]) if q.message else None
    if p is not None:
        try:
            await q.message.edit_reply_markup(reply_markup=keyboard(p))
        except TelegramBadRequest:
            pass
    await q.answer("Сохранено" if p is not None else "Чат не привязан")


@router.message(Command("stop"))
async def stop(m: Message):
    def off():
        with session_scope() as s:
            if c := s.get(BotChat, m.chat.id):
                c.enabled = False
    await asyncio.to_thread(off)
    await m.answer("Уведомления выключены. Включить снова можно в приложении.")


@router.message(Command("stats"))
async def stats(m: Message):
    if not await asyncio.to_thread(linked, m.chat.id):
        return await m.answer(NO_LINK)

    def count():
        with session_scope() as s:
            base = select(func.count()).select_from(Giveaway).where(Giveaway.is_demo.is_(False))
            return s.scalar(base), s.scalar(base.where(Giveaway.status == "active"))
    total, active = await asyncio.to_thread(count)
    await m.answer(f"В базе: {total}\nИдут сейчас: {active}")


@router.message()
async def other(m: Message):
    await m.answer(HELP if await asyncio.to_thread(linked, m.chat.id) else NO_LINK)


async def run() -> None:
    st = get_settings()
    session = AiohttpSession(api=TelegramAPIServer.from_base(st.telegram_api_base)) if st.telegram_api_base else AiohttpSession()
    bot = Bot(st.telegram_bot_token, session=session)
    dp = Dispatcher()
    dp.include_router(router)
    me = await bot.get_me()
    await bot.set_my_commands([BotCommand(command=c, description=d) for c, d in (
        ("ready", "Готовы к участию"), ("stars", "Розыгрыши звёзд"), ("nft", "Розыгрыши NFT"), ("latest", "Новые конкурсы"), ("ending", "Скоро закончатся"), ("settings", "Уведомления"), ("stats", "Сколько в базе"), ("stop", "Выключить"))])
    log.info("Бот @%s запущен", me.username)
    task = asyncio.create_task(service.loop(bot, me.username))
    try:
        await dp.start_polling(bot)
    finally:
        task.cancel()
        await bot.session.close()


if __name__ == "__main__":
    logs.setup("bot")
    if not get_settings().telegram_bot_token:
        sys.exit("TELEGRAM_BOT_TOKEN не задан. Инструкция: docs/TELEGRAM_BOT.md")
    asyncio.run(run())
