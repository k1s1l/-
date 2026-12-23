"""Оценка риска и прозрачности. Каждый вывод — отдельная объяснимая проверка."""
import re
from dataclasses import dataclass
from datetime import UTC, datetime

from .text import strip_footer

VERDICTS = {
    "verified": "Проверенный источник",
    "insufficient": "Недостаточно информации",
    "review": "Требуется дополнительная проверка",
    "dangerous": "Потенциально опасный конкурс",
}

# (код, серьёзность, подпись, выражение)
_SEND = r"(?:отправ|перевед|перевест|скин(?:ь|уть|ьте) |пришли|внес|оплат|send|transfer|deposit|надішл|переказ)"
_COIN = r"(?:\d[\d.,\s]*(?:ton|usdt|trx|btc|eth|sol|руб|₽|\$|грн|₴|зв[её]зд|stars)|\$\s?\d|криптовалют|комисси|взнос|fee\b)"
RULES = [
    ("seed", "critical", "Просят seed-фразу или приватный ключ", re.compile(r"(?i)(?:введи|введ[іи]ть|укажи|отправь|пришли|сообщи|скинь|скопируй|вставь|надішли|понадоб|потребу|нужн|подтверд|enter|send|share|provide|submit|paste|need|require|confirm|import)\w*[^.\n]{0,60}(?:seed[\s-]*(?:phrase|фраз)|сид[\s-]*фраз|мнемоник|приватн\w+ ключ|private key|recovery phrase|secret phrase|(?:12|24) (?:слов|words))")),
    ("password", "critical", "Просят пароль", re.compile(r"(?i)(?:введи|укажи|отправь|пришли|сообщи|скинь|надішли|enter|send|share)\w*[^.\n]{0,30}(?:парол|password)|(?:логин|login) (?:и|and|та) (?:парол|password)")),
    ("login_code", "critical", "Просят код входа или QR авторизации Telegram", re.compile(r"(?i)(?:введи|укажи|отправь|пришли|сообщи|скинь|надішли|продикту|enter|send|share)\w*[^.\n]{0,30}(?:код (?:из|от|входа|подтвержд|авториз)|смс[\s-]?код|sms code|login code|verification code|confirmation code)|(?:отсканируй|скан\w+|scan)[^.\n]{0,25}\bqr\b[^.\n]{0,40}(?:вход|авториз|telegram|login)")),
    ("transfer", "critical", "Просят перевести деньги, монеты или Stars", re.compile(rf"(?i){_SEND}\w*[^.\n]{{0,25}}{_COIN}[^.\n]{{0,60}}(?:участ|получ|приз|кошел|адрес|верн|удво|enter|receive|claim|wallet|address|back|double)|(?:оплат\w+|внес\w+|pay)[^.\n]{{0,20}}(?:комисси|взнос|доставк|налог|fee|tax|shipping)|double your (?:\w+ )?(?:money|crypto|usdt|btc|eth|ton|stars|deposit|balance|coins)")),
    ("wallet", "high", "Просят подключить криптокошелёк", re.compile(r"(?i)(?:подключ\w*|привяж\w*|привяз\w*|connect|link|під'?єдна\w*)[^.\n]{0,20}(?:кошел|гаман|wallet|metamask|tonkeeper|phantom)")),
    ("deposit", "high", "Участие связано с депозитом или ставками", re.compile(r"(?i)(?:сделай\w*|внеси\w*|от|минимальн\w+|make a|min(?:imum)?) (?:деп\b|депозит|deposit)|пополн\w+ (?:баланс|сч[её]т)|депозит от|deposit (?:at least|of|\$)|казино|casino|букмекер|1xbet|1win|фрибет|freebet|фриспин|free ?spins?")),
    ("lookalike", "high", "Ссылка похожа на поддельный домен", re.compile(r"(?i)(?:https?://|\b)(?:[\w-]*(?:telegrarn|telegrem|te1egram|telegram-(?:gift|star|nft|premium)|t-me|fragmemt|fragrnent|tonkeper|getgerns)[\w-]*)\.\w{2,}")),
    ("purchase", "medium", "Участие требует покупки", re.compile(r"(?i)(?:при|за) (?:каждую )?(?:покупк|заказ)|купи(?:ть|те)?\b[^.\n]{0,30}(?:участ|билет|шанс)|совершите покупк|при заказе|purchase (?:required|to enter)|откройте (?:любой )?вклад|за каждые \d[\d\s]*(?:руб|₽|грн)")),
    ("shortener", "medium", "Сокращённая ссылка скрывает адрес", re.compile(r"(?i)\b(?:bit\.ly|tinyurl\.com|clck\.ru|cutt\.ly|goo\.su|vk\.cc|is\.gd|t\.co|u\.to|rb\.gy|shorturl\.at)/\w+")),
    ("spam", "medium", "Просят рассылать пост в чаты или друзьям", re.compile(r"(?i)(?:отправ\w+|разошл\w+|репост|перешл\w+|send|forward)[^.\n]{0,30}(?:в|to|своим)?\s*\d+[^.\n]{0,12}(?:чат|друз|групп|friend|chat|group)")),
    ("referral", "low", "Выше шансы у тех, кто приглашает друзей", re.compile(r"(?i)приглас\w*[^.\n]{0,30}(?:друз|друг)|за каждого (?:нового )?друг|реферал|referral|invite (?:your )?friends|\d+ билет\w* за|запрос\w+ друз")),
    ("too_easy", "medium", "Обещают гарантированный выигрыш", re.compile(r"(?i)гарантированн\w+ (?:приз|выигрыш|подарок)|каждый (?:участник )?получит|100% (?:выигрыш|win)|guaranteed (?:prize|win)|everyone wins|победит каждый")),
]
# предупреждение «никому не сообщайте код» — это плюс организатору, а не угроза
_NEG = re.compile(r"(?i)(?:\bне |никогда|никому|без |нікол|ніком|never|don'?t|do not|not? |no )[^.!?\n]{0,40}$")


def find_flags(text: str, urls: list[str]) -> list[dict]:
    flags = []
    # требования ищем в самом тексте: рекламный подвал канала и метки в ссылках к конкурсу не относятся
    body = re.sub(r"https?://\S+", " ", strip_footer(text))
    links = text + "\n" + "\n".join(urls)
    for code, sev, label, rx in RULES:
        hay = links if code in ("lookalike", "shortener") else body
        for m in rx.finditer(hay):
            before = hay[max(0, m.start() - 45) : m.start()]
            if sev in ("critical", "high", "medium") and _NEG.search(before):
                continue
            quote = re.sub(r"\s+", " ", hay[max(0, m.start() - 25) : m.end() + 35]).strip()
            flags.append({"code": code, "severity": sev, "label": label, "quote": quote[:180]})
            break
    return flags


@dataclass
class SourceFacts:
    kind: str = "telegram"
    subscribers: int | None = None
    avg_views: int | None = None
    first_post_at: datetime | None = None
    platform_verified: bool = False
    trusted: bool = False
    results_seen: int = 0
    payouts_seen: int = 0
    giveaways_seen: int = 0


@dataclass
class Assessment:
    verdict: str
    score: int
    transparency: int
    checks: list[dict]
    payout_proof: str | None
    flags: list[dict]


def transparency(*, ends: bool, winners: bool, prize: bool, conditions: bool, method: bool, subs_or_actions: bool) -> int:
    return 25 * ends + 20 * winners + 20 * prize + 15 * conditions + 15 * method + 5 * subs_or_actions


def assess(*, flags: list[dict], transp: int, prize_text: str | None, prize_usd: float | None, src: SourceFacts, now: datetime | None = None) -> Assessment:
    now = now or datetime.now(UTC)
    checks: list[dict] = []
    points = 0.0

    def check(name: str, state: str, note: str, weight: int, value: float):
        nonlocal points
        checks.append({"name": name, "state": state, "note": note})
        points += weight * value

    subs = src.subscribers
    if src.platform_verified or src.trusted:
        check("Репутация организатора", "ok", "Аккаунт подтверждён платформой" if src.platform_verified else "Отмечен вами как доверенный", 20, 1)
    elif src.results_seen >= 3 and (subs or 0) >= 5000:
        check("Репутация организатора", "ok", "Крупный канал, который регулярно публикует итоги", 20, 0.8)
    else:
        check("Репутация организатора", "unknown", "Подтверждений репутации не найдено", 20, 0.25)

    age = (now - src.first_post_at).days if src.first_post_at else None
    if age is None:
        check("Возраст канала", "unknown", "Неизвестно", 10, 0.3)
    else:
        note = f"Первая доступная публикация {age // 365} г. {age % 365 // 30} мес. назад" if age >= 365 else f"Первая доступная публикация {age} дн. назад"
        check("Возраст канала", "ok" if age >= 365 else "warn" if age >= 90 else "bad", note, 10, 1 if age >= 365 else 0.5 if age >= 90 else 0)

    if subs is None:
        check("Количество подписчиков", "unknown", "Неизвестно", 10, 0.3)
    else:
        check("Количество подписчиков", "ok" if subs >= 5000 else "warn" if subs >= 500 else "bad", f"{subs:,}".replace(",", " "), 10, 1 if subs >= 5000 else 0.5 if subs >= 500 else 0.1)

    if subs and src.avg_views is not None:
        r = src.avg_views / subs
        # явно накрученные каналы: огромная база и почти нет просмотров
        state = "bad" if r < 0.01 else "warn" if r < 0.05 else "ok"
        check("Активность аудитории", state, f"В среднем {src.avg_views:,} просмотров на пост, {r:.0%} от подписчиков".replace(",", " "), 10, {"bad": 0, "warn": 0.5, "ok": 1}[state])
    else:
        check("Активность аудитории", "unknown", "Неизвестно", 10, 0.3)

    n = src.giveaways_seen
    check("Предыдущие розыгрыши", "ok" if n >= 3 else "warn" if n else "unknown", f"В базе: {n}" if n else "Раньше не встречались", 10, min(n, 5) / 5)

    proof = None
    if src.payouts_seen:
        proof = f"Публикаций о выдаче призов в канале: {src.payouts_seen}"
        check("Подтверждение выдачи призов", "ok", proof, 15, 1)
    elif src.results_seen:
        proof = f"Публикаций с итогами в канале: {src.results_seen}; прямых подтверждений выдачи нет"
        check("Подтверждение выдачи призов", "warn", proof, 15, 0.5)
    else:
        check("Подтверждение выдачи призов", "unknown", "Не найдено", 15, 0)

    check("Прозрачность правил", "ok" if transp >= 75 else "warn" if transp >= 45 else "bad", f"{transp} из 100: срок, победители, приз, условия, способ выбора", 15, transp / 100)

    if prize_text is None:
        check("Реальность призового фонда", "unknown", "Приз не назван", 10, 0.2)
    elif prize_usd and subs is not None and prize_usd > 3000 and subs < 2000 and not (src.platform_verified or src.trusted):
        check("Реальность призового фонда", "bad", f"Фонд ≈ ${prize_usd:,.0f} слишком велик для канала такого размера".replace(",", " "), 10, 0)
        flags = [*flags, {"code": "unreal_prize", "severity": "high", "label": "Фонд слишком велик для такого канала", "quote": prize_text}]
    else:
        check("Реальность призового фонда", "ok" if prize_usd else "unknown", "Соразмерен каналу" if prize_usd else "Стоимость приза оценить нельзя", 10, 0.8 if prize_usd else 0.5)

    sev = [f["severity"] for f in flags]
    worst = "critical" if "critical" in sev else "high" if "high" in sev else "medium" if "medium" in sev else None
    check("Подозрительные требования", {"critical": "bad", "high": "bad", "medium": "warn", None: "ok"}[worst], "; ".join(f["label"] for f in flags) or "Не обнаружены", 0, 0)

    score = points - 60 * sev.count("critical") - 25 * sev.count("high") - 8 * sev.count("medium")
    established = src.platform_verified or src.trusted or ((subs or 0) >= 5000 and (age or 0) >= 365 and src.results_seen >= 3)
    if "critical" in sev or sev.count("high") >= 2:
        verdict = "dangerous"
    elif "high" in sev:
        verdict = "review"
    elif established:
        verdict = "verified"
    elif prize_text is None or transp < 45 or (subs is None and age is None):
        verdict = "insufficient"
    else:
        verdict = "review"
    return Assessment(verdict, max(0, min(100, round(score))), transp, checks, proof, flags)
