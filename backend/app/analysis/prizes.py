"""Призы, их размер и число победителей. Ничего не достраиваем: нет в тексте — None."""
import re
from dataclasses import dataclass, field

from .text import EMOJI, clean_line, strip_footer

TYPES = ("stars", "gifts", "nft", "ton", "money", "premium", "other")
NUM = r"(?<![\d.,#+])(?P<n>\d{1,3}(?:[ .,]\d{3})+(?:,\d\d)?(?!\d)|\d+(?:[.,]\d{1,2})?)[^\S\n]?(?:(?P<k>к|k|тыс\.?|тысяч\w*|млн|миллион\w*|мільйон\w*|million)(?![а-яёa-z]))?"
S = r"[^\S\n]*"
_STAR_W = r"(?:telegram|телеграм\w*|тг|tg)?[\s-]*(?:stars?\b|зв[её]зд\w*|зірок|зірк\w*|зірочок|⭐|🌟)"
STARS = re.compile(rf"(?i){NUM}{S}{_STAR_W}")
STARS_REV = re.compile(rf"(?i)(?:telegram stars|зв[её]зд\w*|⭐️?)\s*[x×:—-]{S}{NUM}(?!\s*[).]|\s*мест)")
STARS_ANY = re.compile(
    r"(?i)telegram stars|(?:тг|tg|телеграм\w*)[\s-]*(?:stars|зв[её]зд|зірок|зірк)|(?:розыгрыш|раздач|разыгр|розіграш|роздач|конкурс)\w*\s+(?:на\s+)?(?:зв[её]зд|зір)|stars giveaway|giveaway stars|free stars|на зв[её]зды"
)
MONEY = [
    ("USD", re.compile(rf"(?i)\$\s?{NUM}|{NUM.replace('?P<n>', '?P<n2>').replace('?P<k>', '?P<k2>')}{S}(?:\$(?![A-Za-z])|💲|usdt\b|usdc\b|usd\b|долл\w*|доларів|баксов)")),
    ("RUB", re.compile(rf"(?i){NUM}{S}(?:₽|руб\w*|р\.(?!\w)|р\b|rub\b)")),
    ("UAH", re.compile(rf"(?i){NUM}{S}(?:₴|грн\b|гривень|гривен|uah\b)")),
    ("EUR", re.compile(rf"(?i)€\s?{NUM}|{NUM.replace('?P<n>', '?P<n2>').replace('?P<k>', '?P<k2>')}{S}(?:€|евро\b|євро\b|eur\b)")),
    ("TRY", re.compile(rf"{NUM}{S}(?:₺|TRY\b)")),
    ("BTC", re.compile(rf"(?i){NUM}{S}(?:btc|биткоин\w*)\b")),
    ("ETH", re.compile(rf"(?i){NUM}{S}eth\b")),
]
TON = re.compile(rf"{NUM}{S}(?:TON|ТОН|ton|тон|Ton|Toncoin|toncoin|GRAM|Gram|gram)(?:s|ов|ів|а)?\b")
NFT = re.compile(r"(?i)\bnft|\bнфт|t\.me/nft/")
NFT_ITEM = re.compile(r"(?:[A-Z][A-Za-z'’]*(?:-[A-Z][a-z]+)?(?:[ -][A-Z][A-Za-z'’-]*){0,3}) ?#\d{2,7}")
NFT_N = re.compile(r"(?i)(?<![\d#])(\d{1,5})\s*(?:x\s*)?(?:nft|нфт)|(?:nft|нфт)\s*[x×х]\s*(\d{1,4})")
GIFTS = re.compile(r"(?i)telegram gifts?|(?:тг|tg|телеграм\w*)[\s-]*(?:подар|гифт|gift)|\bгифт\w*|\bмиш(?:ка|ки|ку|ек)\b|подар\w* (?:в )?(?:телеграм|telegram)|подарунк\w* (?:в )?telegram|collectible gift")
GIFT_N = re.compile(r"(?i)(?<![\d#])(?<!\d )([1-9]\d{0,4})\s*(?:(?:telegram|тг|tg|крутых|классных|любых|редких)\s)?(?:подарк\w*|подарунк\w*|гифт\w*|gifts?\b|миш(?:ек|ки)|🎁|🧸)")
PREMIUM = re.compile(r"(?i)(?:telegram|тг|tg|телеграм\w*)[\s-]*(?:premium|премиум|преміум|прем\b)|(?:premium|премиум\w*|преміум) (?:в )?(?:telegram|телеграм)|подписк\w+ premium|\bpremium на \d")
PREMIUM_N = re.compile(r"(?i)(?<!\d)(\d{1,4})[\s-]*(?:[xх×]\s*)?(?:[xх×]\s*)?(?:подписк\w*\s*)?(?:telegram|тг|tg)?\s*(?:premium|премиум)")
ITEMS = re.compile(
    r"(?i)\b(?:iphone(?: \d+)?(?: (?:pro max|pro|duo|air|plus))*|airpods(?: (?:pro|max))?(?: \d)?|macbook(?: (?:air|pro))?|ipad|apple watch|айфон\w*|"
    r"playstation ?\d?|ps ?5|xbox|nintendo switch ?2?|steam deck|steam (?:keys?|gift cards?|wallet)|ключ\w* steam|dyson|"
    r"gta (?:6|vi)|robux|робукс\w*|v-bucks|голд[ыу]|скин\w*|battle ?pass|бп\b|gift cards?|сертификат\w*|сертифікат\w*|"
    r"автомобил\w*|квартир\w*|ноутбук\w*|смартфон\w*|наушник\w*|навушник\w*|приставк\w*|колонк\w*|мерч\w*|футболк\w*|книг\w*|книж\w*|"
    r"vip-билет\w*|билет\w* (?:на|в) (?!розыгр|участ)\w+|дрон\w*|e-?books?|books?|hoodies?|t-shirts?|game keys?|headphones?|keyboards?|mouse|gpu|rtx ?\d+|monitor|controller)\b"
)
_NOT_PRIZE = re.compile(r"(?i)(?:\bза(?: кажд\w+)?|\bот|\bвід|покупк\w*(?: от)?|цена:?|достиг\w*(?: уже)?|флор\w*|стоимост\w*|стоит|сумм\w* от|деп\w*|\bfrom|\bfor every|every|\bper|spend|заказ\w* от)\s*[$€]?$")
DISCOUNT = re.compile(r"(?i)скидк\w* (?:до )?\d|знижк\w* (?:до )?\d|\d+ ?% off|рыночн\w+ капитал|капитализаци|market cap")
CONDITION = re.compile(
    r"(?i)подпи[сш]|підпи[сш]|репост|переслать|перешл|поделит|реакц|реакт|\bлайк|вподоб|коммент|комент|пригласи|приглаша|запроси|нажать|нажми|жми|натисн|"
    r"буст|забуст|голосу|голос за|запусти|зарегистр|зареєстр|отправ\w* пост|напи(?:сать|ши)|не отпис|остав(?:ить|ь|ьте)|отмет(?:ить|ь|ьте)|"
    r"\bsubscribe|\bfollow\b|\bjoin\b|retweet|repost|\bshare\b|\blike\b|\bcomment|\binvite|\btag (?:a|your|\d|two|three)|sign ?up|register|\bboost\b|\bstart the bot|"
    r"быть подписчик|в профил[еі]\b|уровень telegram|бути підпис|купи(?:ть|те)?\b|пополн|депозит|deposit|выполн\w+ задани|\bupvote"
)
DATE_LIKE = re.compile(r"(?i)\d\s*(?:янв|фев|мар|апр|мая|июн|июл|авг|сент|окт|нояб|дек|груд|січ|jan|dec|час|мин|сут|дн[яей]|недел)|\d{1,2}[.:]\d\d|\b20\d\d\b")
_PLACE = re.compile(r"(?i)^\W*(?P<a>\d{1,4})(?:\s*[-–—]\s*(?P<b>\d{1,5}))?\s*[-–]?\s*(?:\)|\.|(?:е |ое |е)?мест[оа]?\b|місц[ея]|st\b|nd\b|rd\b|th\b|place)(?:\s*(?P=a)?\s*(?:мест[оа]|місц[ея]|place))?\s*[-–—:.]*\s*(?P<rest>.*)$")

WORDS = {
    "один": 1, "одного": 1, "одному": 1, "одна": 1, "one": 1, "два": 2, "двое": 2, "двух": 2, "двум": 2, "дві": 2, "двоє": 2, "двоих": 2, "two": 2,
    "три": 3, "трое": 3, "трём": 3, "трем": 3, "трёх": 3, "трех": 3, "троих": 3, "троє": 3, "трьох": 3, "three": 3,
    "четыре": 4, "четверо": 4, "четырёх": 4, "четырех": 4, "чотири": 4, "four": 4, "пять": 5, "пятеро": 5, "пяти": 5, "п'ять": 5, "five": 5,
    "шесть": 6, "шести": 6, "семь": 7, "семи": 7, "восемь": 8, "десять": 10, "десяти": 10, "ten": 10, "двадцать": 20,
}
_W_ALT = "|".join(sorted(WORDS, key=len, reverse=True))
_WIN_ADJ = r"(?:(?:случайн\w+|счастлив\w+|random|lucky|щаслив\w+|наш\w+|подписчик\w+|призов\w+|new)\s+){0,2}"
_WIN_N = r"(?:победител\w*|переможц\w*|winners?\b|счастливчик\w*|щасливц\w*|мест\b(?!о|а)|місць\b)"
WINNERS = [
    re.compile(r"(?i)(?:призовых мест|призових місць|мест|количество победителей|кількість переможців|число победителей)\s*[:—-]?\s*(\d{1,6})(?!\s*[.:]\d)"),
    re.compile(r"(?i)(?:победителей|переможців|winners)\s*[:—–]\s*(\d{1,6})(?!\s*[.:/]\d|\s*(?:декаб|янв|груд|січ))"),
    re.compile(rf"(?i)(?<![\d.:#])(\d{{1,3}}(?:[ ,]\d{{3}})+|\d{{1,6}})(?:-?(?:о?х|ти|м)(?=\s))?[\s-]*{_WIN_ADJ}{_WIN_N}"),
]
WINNERS_W = re.compile(rf"(?i)\b({_W_ALT})\s+{_WIN_ADJ}(?:{_WIN_N}|человек\w*|подписчик\w*|люд\w*|people|followers)")


@dataclass
class Prize:
    type: str
    label: str
    amount: float | None = None
    unit: str | None = None


@dataclass
class PrizeInfo:
    prizes: list[Prize] = field(default_factory=list)
    winners: int | None = None

    @property
    def text(self) -> str | None:
        labels = [p.label for p in self.prizes if p.label]
        return " + ".join(labels)[:300] or None


def _num(n: str, k: str | None) -> float:
    n = re.sub(r"(?<=\d{3}),\d\d$", "", n.strip()) if re.match(r"\d{1,3}[ .,]\d{3}", n) else n.strip()
    if re.fullmatch(r"\d{1,3}(?:[ .,]\d{3})+", n):
        v = float(re.sub(r"[ .,]", "", n))
    else:
        v = float(n.replace(",", "."))
    k = (k or "").lower()
    if k[:1] in ("к", "k") or k.startswith("тыс"):
        v *= 1000
    elif k:
        v *= 1_000_000
    return v


def fmt(v: float) -> str:
    return f"{v:,.0f}".replace(",", " ") if v == int(v) else f"{v:g}"


def _amounts(rx: re.Pattern, line: str) -> list[float]:
    out = []
    for m in rx.finditer(line):
        g = m.groupdict()
        if _NOT_PRIZE.search(line[: m.start()]) or line[m.end() :].lstrip().startswith("="):
            continue
        n, k = (g["n"], g.get("k")) if g.get("n") else (g.get("n2"), g.get("k2"))
        if n and (v := _num(n, k)) > 0:
            out.append(v)
    return out


def find_winners(text: str, places: int = 0) -> int | None:
    for rx in WINNERS:
        if m := rx.search(text):
            n = int(re.sub(r"\D", "", m[1]))
            if 0 < n <= 200_000:
                return n
    if m := WINNERS_W.search(text):
        return WORDS[m[1].lower()]
    return places if places >= 2 else None


def extract(text: str, on_telegram: bool = True) -> PrizeInfo:
    text = strip_footer(text)
    lines = [ln for ln in text.split("\n") if ln.strip() and not re.match(r"(?i)\W*(?:купить|продать|обменять|buy|sell) ", ln) and not DISCOUNT.search(ln)]
    # призы ищем вне строк с условиями: «подпишись на Karina NFT» — это не приз
    body = [ln for ln in lines if not CONDITION.search(ln) or re.search(r"(?i)розыгрыш|разыгр|розігр|giveaway|\bwin\b|приз", ln)]
    btxt = "\n".join(body)
    place_lines: list[tuple[int, str]] = []
    top = 0
    for ln in body:
        m = _PLACE.match(ln)
        if m and m["rest"].strip():
            a, b = int(m["a"]), int(m["b"] or m["a"])
            if a == top + 1 and b >= a:
                place_lines.append((b - a + 1, m["rest"]))
                top = b
    # нумерованный список каналов или шагов — это не призовые места
    prizeish = [r for _, r in place_lines if not re.search(r"@\w|t\.me/|https?:", r) and (re.search(r"\d", r) or any(x.search(r) for x in (NFT, GIFTS, PREMIUM, ITEMS, STARS_ANY)))]
    if len(prizeish) * 2 < len(place_lines) and not re.search(r"(?im)^\W*1\)?\s*мест|1st|1 place", btxt):
        place_lines, top = [], 0
    if place_lines and (m := re.search(r"(?i)(?:и |та |and )?(?:ещ[её]|ще) (\d{1,5}) (?:приз|подар|мест|місц|nft|нфт)", btxt)):
        top += int(m[1])
    in_places = {r for _, r in place_lines}
    free = [ln for ln in body if not any(r in ln for r in in_places)]
    winners = find_winners(text, top if len(place_lines) >= 2 else 0)
    each = bool(re.search(r"(?i)[x×х]\s*\d+ победител|\bпо \$?\d|каждому (?:из )?победител|каждый победител|кожному переможц|\beach\b", btxt))

    def total(rx: re.Pattern) -> float | None:
        placed = sum(n * max(v) for n, r in place_lines if (v := _amounts(rx, r)))
        loose = [v for ln in free for v in _amounts(rx, ln)]
        if placed:
            return max([placed, *loose]) if len(loose) == 1 else placed
        if not loose:
            return None
        same = len(set(loose)) == 1  # «100 GRAM: 50 победителей по 2» — итог уже назван, умножать нельзя
        if head := [v for ln in free[:2] for v in _amounts(rx, ln)]:
            loose = head  # сумма из заголовка важнее упомянутых ниже
        return max(loose) * winners if each and winners and same else max(loose)

    info = PrizeInfo(winners=winners)
    add = info.prizes.append

    stars = total(STARS) or total(STARS_REV)
    if stars:
        add(Prize("stars", f"{fmt(stars)} Stars", stars, "XTR"))
    elif STARS_ANY.search(btxt):
        add(Prize("stars", "Telegram Stars"))

    items = list(dict.fromkeys(m[0].strip() for m in NFT_ITEM.finditer(btxt)))
    if items or NFT.search(btxt):
        m = NFT_N.search(btxt)
        n = int(m[1] or m[2]) if m else 0
        n = max(n, len(items))
        names = ", ".join(items[:3]) + (f" и ещё {n - 3}" if len(items) > 3 else "")
        add(Prize("nft", names or (f"NFT × {n}" if n > 1 else "NFT-подарок"), n or None, "NFT"))

    ton = total(TON) if on_telegram or re.search(r"\bTON\b|Toncoin", btxt) else None
    if ton:
        coin = "GRAM" if re.search(r"(?i)\d\s*gram", btxt) else "TON"  # новое имя Toncoin
        add(Prize("ton", f"{fmt(ton)} {coin}", ton, "TON"))
    in_game = re.search(r"(?i)виртуальн\w+ валют|игров\w+ валют|in-game (?:currency|money)", btxt)
    for cur, rx in MONEY if not in_game else []:
        if v := total(rx):
            sign = {"USD": "${}", "RUB": "{} ₽", "UAH": "{} ₴", "EUR": "€{}", "TRY": "{} ₺"}.get(cur, "{} " + cur)
            add(Prize("money", sign.format(fmt(v)), v, cur))

    if PREMIUM.search(btxt):
        m = PREMIUM_N.search(btxt)
        n = int(m[1]) if m else 0
        add(Prize("premium", f"{n} × Telegram Premium" if n > 1 else "Telegram Premium", n or None, "PREMIUM"))

    if not items and (m := GIFT_N.search(btxt)) and on_telegram and not NFT.search(m[0]) and (GIFTS.search(btxt) or not ITEMS.search(btxt)):
        add(Prize("gifts", f"{m[1]} Telegram-подарков" if int(m[1]) > 4 else f"Telegram-подарки × {m[1]}", float(m[1]), "GIFT"))
    elif GIFTS.search(btxt) and not any(p.type == "nft" for p in info.prizes):
        add(Prize("gifts", "Telegram-подарок"))

    label = lambda x: "билеты" if x.lower().startswith("билет") else re.sub(r"\s+", " ", x).strip()  # noqa: E731
    goods = list({re.sub(r"\W", "", m[0].lower())[: 4 if re.match("[а-я]", m[0].lower()) else 30]: label(m[0]) for m in ITEMS.finditer(btxt)}.values())
    if goods:
        add(Prize("other", ", ".join(goods[:3])))
    if not info.prizes:
        named = [clean_line(r)[:60] for _, r in place_lines[:3] if len(clean_line(r)) > 3 and not re.search(r"@|t\.me|жетон|https?:|призов\w* мест|^\w+_\w+$", r)]
        for m in [] if named else re.finditer(r"(?i)(?:разыгрыва\w+|разыграем|розігру\w+|розыгрыш|розіграш|win|giving away)\s+(?:for you\s+)?(?P<x>[^.!?\n]{4,80})", btxt):
            x = re.sub(r"(?i)^(?:на|for)\s+", "", clean_line(EMOJI.sub(" ", m["x"])).rstrip(" :;,—-"))
            if re.search(r"\d", x) and len(x) > 5 and not DATE_LIKE.search(x) and not re.search(r"(?i)призов\w* мест", x):
                named = [x]
                break
        if named:
            add(Prize("other", "; ".join(named)))
    return info


def primary_type(prizes: list[Prize], title: str) -> str:
    if not prizes:
        return "other"
    kinds = [p.type for p in prizes]
    for t, rx in (("stars", STARS_ANY), ("nft", NFT), ("ton", TON), ("premium", PREMIUM)):
        if t in kinds and (rx.search(title) or (t == "stars" and STARS.search(title))):
            return t
    return min(kinds, key=("nft", "stars", "ton", "money", "gifts", "premium", "other").index)
