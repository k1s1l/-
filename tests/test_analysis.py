"""Анализатор на текстах, повторяющих формат настоящих публикаций."""
from datetime import UTC, datetime, timedelta

import pytest

from backend.app.analysis.analyze import RawPost, analyze
from backend.app.analysis.dates import find_deadline
from backend.app.analysis.detect import classify
from backend.app.analysis.risk import SourceFacts, assess, find_flags
from backend.app.analysis.text import normalize, strip_winners, text_hash

PUB = datetime(2026, 12, 20, 12, 0, tzinfo=UTC)


def run(text, **kw):
    return analyze(RawPost("telegram", "x", "https://t.me/x/1", text, PUB, **kw), now=PUB)


@pytest.mark.parametrize(("text", "lang", "expected"), [
    ("Итоги 24 декабря в 19:25 МСК", "ru", "2026-12-24T16:25"),
    ("Дата розыгрыша: 12:00, 28.12.2026 MSK (5 дней)", "ru", "2026-12-28T09:00"),
    ("Подведение итогов: 23:00 25-12-2026 (Московское время)", "ru", "2026-12-25T20:00"),
    ("Итоги Конкурса:\nДата: 24.12.2026\nВремя: 12:00 МСК", "ru", "2026-12-24T09:00"),
    ("Осталось: 6 д 23 ч", "ru", "2026-12-27T11:00"),
    ("Итоги через 48 часов", "ru", "2026-12-22T12:00"),
    ("Итоги завтра в 20:00", "ru", "2026-12-21T17:00"),
    ("Розыгрыш пройдёт до 5 января", "ru", "2027-01-05T20:59"),
    ("Підсумки 25 грудня о 18:00 за Києвом", "uk", "2026-12-25T16:00"),
    ("Giveaway ends Dec 31, 2026 at 6 PM UTC", "en", "2026-12-31T18:00"),
    ("Winners will be announced in 3 days", "en", "2026-12-23T12:00"),
])
def test_deadline(text, lang, expected):
    assert find_deadline(normalize(text), PUB, lang).at.isoformat()[:16] == expected


@pytest.mark.parametrize("text", ["Наш канал открылся 12.05.2020", "Скидка 20% на всё, цена 1500", "С 24 декабря работаем по-новому", ""])
def test_no_deadline_is_none(text):
    assert find_deadline(text, PUB) is None


@pytest.mark.parametrize(("text", "ptype", "prize", "winners"), [
    ("🎁РОЗЫГРЫШ 600 TELEGRAM STARS\n🥇1 место — 300 ⬆️\n🥈2 место — 200 ⬆️\n🥉3 место — 100 ⬆️\nУсловия участия\nПодписаться на канал\nИтоги 21 декабря", "stars", "600 Stars", 3),
    ("🎉 Розыгрыш\nПриз: 1 048,00 Stars × 21 победитель\nУчастие бесплатное\nИтоги: 24 декабря\nЖми «Участвовать»", "stars", "22 008 Stars", 21),
    ("Розыгрыш на 1к звезд\nДля участия нужно подписаться на @aaaa\nПризовых мест: 1\nИтоги 25.12.2026", "stars", "1 000 Stars", 1),
    ("РОЗЫГРЫШ NFTx4\nУсловия розыгрыша: подписаться на каналы\nКонец розыгрыша 25.12.2026 18:00", "nft", "NFT × 4", None),
    ("Розыгрыш!\nПриз: Snow Globe #34702\nПодпишись на @aaaa и жми участвовать\nИтоги завтра", "nft", "Snow Globe #34702", None),
    ("Розыгрыш 3 × Telegram Premium\nКак участвовать: подписаться на канал\nПризовых мест: 3\nИтоги 28 декабря", "premium", "3 × Telegram Premium", 3),
    ("500 USDT GIVEAWAY! 10 winners, 50 USDT each\nHow to enter: follow the channel\nEnds Dec 24", "money", "$500", 10),
    ("Розыгрыш 100 TON среди подписчиков\nУсловия: сделать репост\n50 победителей\nИтоги 25 декабря", "ton", "100 TON", 50),
    ("Розіграш 200 зірок\nУмови: підписатися на канал\nПереможців: 4\nПідсумки 25 грудня", "stars", "200 Stars", 4),
])
def test_prizes(text, ptype, prize, winners):
    a = run(text)
    assert (a.prize_type, a.prize_text, a.winners_count) == (ptype, prize, winners)


def test_unknown_stays_unknown():
    a = run("🎁 Розыгрыш!\nУсловия участия: подпишись на @aaaa и жми «Участвовать»\nИтоги 25 декабря")
    assert a.prize_text is None and a.winners_count is None and a.winner_method is None
    a = run("Розыгрыш на 50 звёзд\nУсловия: подписаться на @aaaa")
    assert a.ends_at is None


@pytest.mark.parametrize(("text", "kind"), [
    ("🎉 Результаты розыгрыша:\n#1 » flame\n#2 » kalibr\nПроверить результаты", "results"),
    ("🎉 Розыгрыш завершен!\n🏆 Победители:\n1. @winner", "results"),
    ("Всем кто выиграл в розыгрыше приз выдали", "payout"),
    ("Давайте залетаем в розыгрыш на звёзды в закрепе, два дня осталось", None),
    ("Звезда футбола разыграла комбинацию и забила гол", None),
    ("Voodoo Doll подорожал до $60, пользователи скупают подарок в ожидании крафта\nКак думаете, продолжит расти?\n➖➖➖➖➖➖\n⭐️ Раздачи\nКупить подарки: MRKT", None),
    ("Teacher wins $309k in historic win streak on Wheel of Fortune", None),
])
def test_classify(text, kind):
    assert classify(normalize(text)) == kind


def test_required_subs_and_actions():
    a = run("Розыгрыш 100 звёзд\nУсловия:\n1️⃣ Подписаться на @chan_one и Канал Два\n2️⃣ Сделать репост\n3️⃣ Запустить нашего бота @some_bot\nИтоги 25.12.2026",
            links=[("Канал Два", "https://t.me/chan_two"), ("@some_bot", "https://t.me/some_bot")])
    assert a.required_subs == ["@chan_one", "@chan_two"]
    assert "Репост" in a.extra_actions and "Запуск бота" in a.extra_actions


@pytest.mark.parametrize(("text", "code"), [
    ("Введите seed-фразу для получения приза", "seed"),
    ("Отправь код из Telegram нашему менеджеру", "login_code"),
    ("Укажите логин и пароль от аккаунта", "password"),
    ("Отправьте 5 TON за комиссию, чтобы получить приз", "transfer"),
    ("Send 0.1 ETH to this address and receive double", "transfer"),
    ("Подключите кошелёк на сайте", "wallet"),
    ("Сделай депозит от 500 рублей", "deposit"),
    ("Забирай тут https://telegram-gifts.example.com/x", "lookalike"),
])
def test_flags(text, code):
    assert code in [f["code"] for f in find_flags(text, [])]


@pytest.mark.parametrize("text", ["Никогда не вводите seed-фразу!", "Мы не просим пароль и не сообщайте код из Telegram никому", "Подпишитесь на канал и нажмите «Участвовать»", "Приз отправим победителю в личку"])
def test_warnings_are_not_flags(text):
    assert not [f for f in find_flags(text, []) if f["severity"] in ("critical", "high")]


def test_verdicts():
    old = PUB - timedelta(days=900)
    big = SourceFacts(subscribers=170_000, avg_views=20_000, first_post_at=old, results_seen=5, payouts_seen=1, giveaways_seen=9)
    kw = dict(transp=85, prize_text="100 Stars", prize_usd=1.3, now=PUB)
    assert assess(flags=[], src=big, **kw).verdict == "verified"
    assert assess(flags=[{"code": "seed", "severity": "critical", "label": "x", "quote": ""}], src=big, **kw).verdict == "dangerous"
    assert assess(flags=[], src=SourceFacts(), **{**kw, "transp": 20, "prize_text": None}).verdict == "insufficient"
    small = assess(flags=[], src=SourceFacts(subscribers=120, first_post_at=PUB - timedelta(days=20)), **{**kw, "prize_usd": 50_000.0})
    assert small.verdict == "review" and small.flags[0]["code"] == "unreal_prize"


def test_winner_names_are_removed_and_counters_ignored():
    t = "Розыгрыш 50 звёзд\nУсловия: подписка\nУчастников: 21\n\nПобедители розыгрыша:\n1. @secret_name - 676gu4"
    assert "secret_name" not in strip_winners(normalize(t))
    base = "Розыгрыш 50 звёзд\nУсловия: подписка\nУчастников: "
    assert text_hash(base + "21") == text_hash(base + "9000")
    assert text_hash(base + "21") != text_hash(base.replace("50", "70") + "21")


# регрессии, найденные на живых публикациях
def test_named_total_is_not_multiplied():
    assert run("РОЗЫГРЫШ 100 GRAM\n50 победителей по 2 GRAM\nУчастие бесплатное.\nПодпишись на @some_channel.\nИтоги: 29 декабря в 17:43 МСК.").prize_text == "100 GRAM"
    assert run("LET'S END WITH A 500 USDT GIVEAWAY!\nREWARDS: 10 winners will get 50 USDT each!\nJoin our event on X!\nDeadline: December 24").prize_text == "$500"


def test_winner_review_is_payout():
    t = "Победитель, выигравший iPhone Duo в совместном с каналами розыгрыше, уже вовсю пользуется им:\nОгромное спасибо, в конкурсах участвую не первый раз, но выиграл впервые"
    assert run(t).kind == "payout"


def test_duration_is_not_a_prize():
    a = run("БОЛЬШОЙ РОЗЫГРЫШ ПОДАРКОВ!\nУчаствовать сможет каждый, подпишись на канал. Розыгрыш продлится всего 2 суток!")
    assert a is None or "суток" not in (a.prize_text or "")


def test_mentioning_seed_is_not_asking_for_it():
    assert not find_flags("Хэллоуин в крипте: потерять сид-фразу; попасться на фейковый розыгрыш", [])
    assert not find_flags("2x Boost: double your mining speed for just 0.25 USDT", [])
    assert find_flags("Для получения приза введите seed-фразу кошелька", [])[0]["code"] == "seed"


def test_footer_and_tickers_are_not_prizes():
    t = "Розыгрыш 50 USDT\n10 победителей разделят приз\nПодпишитесь на каналы и нажмите «Принять участие»\nКупить Stars без KYC\n--------------------\nstars GiveAway RandomGames"
    assert run(t).prize_text == "$50"
    assert run("РОЗЫГРЫШ 5 GRAM\n2 NFT и 5 $GRAM\nПодпишись на @some_channel. Участие бесплатное.\nИтоги: 24 декабря в 11:10 МСК.").prize_text == "NFT × 2 + 5 GRAM"


def test_ads_in_links_and_footer_are_not_flags():
    t = "Розыгрыш 50 USDT, подпишитесь на каналы и нажмите «Принять участие», итоги завтра\n--------------------\nКазино Мемы Фьючерсы"
    assert not find_flags(t, ["https://t.me/trade?adSegmentCode=freespininlineshare4"])
    assert {f["code"] for f in find_flags("Розыгрыш PS5! Внесите депозит от 2 000 рублей и получите билет", [])} >= {"transfer", "deposit"}
    assert find_flags("Розыгрыш", ["https://telegram-gift.example.com/x"])[0]["code"] == "lookalike"
