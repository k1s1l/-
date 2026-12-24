"""Раздел «Готовы к участию»: отбор конкурсов и памятка по шагам.

Здесь только подготовка. Подписки и заявки человек оформляет сам.
"""
import re
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..analysis.analyze import ACTION_LABELS
from ..analysis.detect import DIGEST
from ..models import Giveaway, utcnow

SAFE_FLAGS = {"referral"}  # приглашения друзей повышают шансы, но не говорят об обмане
PRIVATE = re.compile(
    r"(?i)паспорт|номер\w* (?:карт|телефон)|данные карт|(?:укажи|отправ|пришли|введи|надішли|оставь)\w*[^.\n]{0,30}(?:карт[уы]|телефон|снилс|\bинн\b)|"
    r"passport|(?:credit|bank) card|\bkyc\b|верификаци\w+ личност|social security"
)
WALLET = re.compile(r"(?i)кошел[её]к|гаман\w+|\bwallet|\bwalt\b")
PAID = re.compile(r"(?i)оплачен\w* подписк|подписк\w* оплачен|кажды\w+ куплен")
EXCHANGE = re.compile(r"(?i)\b(?:bybit|bingx|binance|okx|mexc|bitget|kucoin|htx|gate\.io)\b|\bторгу(?:й|йте|йся)\b|криптобирж")
MASS = re.compile(r"(?i)рассылк|розсилк|разошл\w+")
GEO = re.compile(r"(?i)только (?:для )?(?:жител|граждан|резидент)\w*[^\n]{0,40}|тільки (?:для )?(?:мешканц|громадян)\w*[^\n]{0,40}|eligibility:\s*(?:us|usa|canada|uk)\b[^\n.]{0,20}|(?:us|usa|canada) (?:shipping |residents )?only|open to (?:us|usa) residents")
PAY = re.compile(r"(?i)купленн|покупай|депозит|deposit|пополн|купи(?:ть|те)?\b|покупк|закуп|приобрет|purchase (?:is )?required|оплат|own any|владе(?:ть|лец)|промокод")
PRESS = re.compile(r"(?i)(?:нажм|нажать|жми|тисни|натисн|кнопк|click|press|tap)\w*[^\n]{0,60}(?:участ|прин(?:ять|има)|join|participat|enter|кнопк|button)|кнопк")
BUILT = {ACTION_LABELS[k] for k in ("purchase",)}
STEP = {
    "Репост": "Сделайте репост так, как просит организатор",
    "Комментарий": "Оставьте комментарий под публикацией",
    "Реакция или лайк": "Поставьте реакцию или лайк",
    "Буст канала": "Буст канала: проверьте в условиях, обязателен ли он (нужен Telegram Premium)",
    "Приглашение друзей": "Приглашение друзей: проверьте в условиях, обязательно ли оно",
    "Запуск бота": "Запустите бота из публикации. Код входа и пароль ему не сообщайте",
    "Регистрация": "Зарегистрируйтесь на странице организатора. Пароль придумайте новый",
    "Задания": "Выполните задания, перечисленные в условиях",
}


def problems(g: Giveaway) -> list[str]:
    """Почему конкурс нельзя считать готовым. Пусто — готов."""
    out = []
    text = "\n".join([g.description, *g.conditions])
    if g.is_demo:
        out.append("Демонстрационная запись")
    if g.status != "active" or (g.ends_at and g.ends_at <= utcnow()):
        out.append("Конкурс не идёт")
    if g.ends_at is None:
        out.append("Срок не указан")
    if g.prize_text is None:
        out.append("Приз не назван")
    if not (g.required_subs or g.extra_actions or PRESS.search(text) or len(g.conditions) >= 2):
        out.append("Правила непонятны")
    if DIGEST.search(g.description[:200]):
        out.append("Это подборка, а не один конкурс")
    if g.verdict == "dangerous":
        out.append("Признаки мошенничества")
    out += [f["label"] for f in g.flags if f["code"] not in SAFE_FLAGS]
    if BUILT & set(g.extra_actions) or PAY.search("\n".join(g.conditions)) or PAID.search(text):
        out.append("В условиях упомянуты покупка, пополнение или владение товаром")
    if WALLET.search(text):
        out.append("Нужен криптокошелёк")
    if EXCHANGE.search(text):
        out.append("Акция криптобиржи: могут потребоваться документы и торговля")
    if MASS.search(text):
        out.append("Просят рассылку")
    if m := GEO.search(text):
        out.append(f"Ограничение по стране: {m[0].strip()}")
    if g.ends_at and g.ends_at - g.published_at > timedelta(days=120):
        out.append("Срок слишком далёкий, проверьте его вручную")
    if PRIVATE.search(text):
        out.append("Упомянуты личные данные, телефон или карта")
    return list(dict.fromkeys(out))


def steps(g: Giveaway) -> list[dict]:
    """Действия по порядку. Только то, что следует из публикации."""
    out = [{"text": "Откройте оригинал и перечитайте условия", "url": g.url}]
    if g.source.kind == "gamerpower":  # каталог сам даёт пошаговую инструкцию
        return out + [{"text": c, "url": None} for c in g.conditions]
    for s in g.required_subs:
        handle = re.fullmatch(r"@(\w+)", s)
        out.append({"text": f"Подпишитесь: {s.replace(' (закрытая ссылка)', '')}" + ("" if handle else " (ссылка в публикации)"), "url": f"https://t.me/{handle[1]}" if handle else None})
    out += [{"text": STEP[a], "url": None} for a in g.extra_actions if a in STEP]
    if PRESS.search("\n".join([g.description, *g.conditions])):
        out.append({"text": "Нажмите кнопку участия под публикацией", "url": g.url})
    out.append({"text": "Сохраните конкурс в избранное, чтобы проверить итоги", "url": None})
    return out


def rank(g: Giveaway) -> tuple:
    """Stars, затем NFT и подарки, затем где больше победителей, затем где скоро срок. Цена приза не влияет."""
    types = {p.type for p in g.prizes} | {g.prize_type}
    kind = next((i for i, t in enumerate(("stars", "nft", "gifts", "ton")) if t in types), 4)
    kind += 5 * (g.source.kind == "gamerpower")  # бесплатные раздачи игр — не розыгрыши, они в конце
    return kind, 0 if (g.winners_count or 0) >= 20 else 1, g.ends_at


def ready(s: Session) -> list[Giveaway]:
    q = select(Giveaway).where(
        Giveaway.status == "active", Giveaway.is_demo.is_(False), Giveaway.verdict != "dangerous",
        Giveaway.ends_at > utcnow(), Giveaway.prize_text.is_not(None),
    )
    out, seen = [], set()
    for g in sorted((g for g in s.scalars(q) if not problems(g)), key=lambda g: (rank(g), -(g.source.subscribers or 0))):
        key = (g.prize_text, g.ends_at)
        if key not in seen:  # один розыгрыш в нескольких каналах показываем один раз
            seen.add(key)
            out.append(g)
    return out
