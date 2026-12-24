"""Извлечение срока окончания. Возвращает None, если срок в тексте не назван."""
import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

MSK = timezone(timedelta(hours=3))
KYIV = ZoneInfo("Europe/Kyiv")

_MONTHS: dict[str, int] = {}
for i, names in enumerate(
    [
        "янв январ січ січн jan january", "фев феврал лют лютого feb february", "мар март берез березн mar march",
        "апр апрел квіт квітн apr april", "мая май трав травн may", "июн черв червн jun june",
        "июл лип липн jul july", "авг август серп серпн aug august", "сен сент сентябр верес вересн sep sept september",
        "окт октябр жовт жовтн oct october", "ноя нояб ноябр листопад nov november", "дек декабр груд грудн dec december",
    ],
    1,
):
    for n in names.split():
        _MONTHS[n] = i
_M_ALT = "|".join(sorted(_MONTHS, key=len, reverse=True))

_TIME = r"(?P<h>[01]?\d|2[0-4])(?::|\.(?=\d\d\s*(?:мск|msk|utc|по)))(?P<mi>[0-5]\d)(?:\s*(?P<ap>am|pm))?"
_DATE_NUM = re.compile(r"(?<![\d.:/-])(?P<d>[0-3]?\d)[./-](?P<m>[01]?\d)(?:[./-](?P<y>20\d\d|\d\d))?(?![\d/:-]|\.\d)")
_DATE_ISO = re.compile(r"(?<!\d)(?P<y>20\d\d)-(?P<m>[01]\d)-(?P<d>[0-3]\d)(?!\d)")
_DATE_WORD = re.compile(rf"(?i)(?<!\d)(?P<d>[0-3]?\d)(?:-?го|st|nd|rd|th)?\s+(?:of\s+)?(?P<mn>{_M_ALT})[а-яіa-z]*\.?(?:,?\s+(?P<y>20\d\d))?")
_DATE_EN = re.compile(r"(?i)\b(?P<mn>jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(?P<d>[0-3]?\d)(?:st|nd|rd|th)?(?!\d|:|\s*(?:am|pm))(?:,?\s+(?P<y>20\d\d))?")
_TIME_RE = re.compile(rf"(?i)(?<![\d.]){_TIME}(?!\d)")
_HOUR_RE = re.compile(r"(?i)(?:\bв|\bо|\bat)\s+(?P<h>[01]?\d|2[0-3])\s*(?:(?P<ap>am|pm)\b|час|ч\b|годин)|\b(?P<h2>1[0-2]|[1-9])\s*(?P<ap2>am|pm)\b")

_MARK = re.compile(
    r"(?i)итог|результат|подвед|заверш|законч|оконч|конец|финал|розыгрыш состо|дата розыгр|дедлайн|разыгра[еюё]м|разыграют|"
    r"победител\w* (?:выбер|объяв|определ|назов|узна)|(?:выбер|определ|назов)\w*\s+(?:\w+\s+){0,2}победител|объяв\w* победител|осталось|успе[йв]|длит|"
    r"підсум|заверш|закінч|кінець|переможц\w* (?:обер|огол|визнач)|оберемо|залишилось|трива|"
    r"\bends?\b|ending|deadline|until|\btill\b|\bby\b|closes?|closing|expires?|winners? (?:will|announced|drawn|picked)|"
    r"draw(?:n|ing)?\b|results?|time left|through"
)
_UNTIL = re.compile(r"(?i)(?:\bдо|\bпо|\bуntil|\buntil|\btill|\bby|\bends?:?)\s*(?:конца\s*)?$")
# «приз нужно забрать до…» и «например, 27 июля» — не срок розыгрыша
_NOT_END = re.compile(r"(?i)(?:\bзабра(?:ть|ти)|получить приз\w*|отримати приз\w*|claim (?:your|the|their) prize\w*|redeem)[^\n]{0,25}$|(?:например|наприклад|for example|e\.g\.),?\s*$")
_START = re.compile(r"(?i)(?:\bс|\bз|\bfrom|старт\w*|начал\w*|start\w*|послед\w+ пост\w*)\s*$")

_UNIT = (
    r"(?P<u>мин(?:ут\w*)?\.?|min(?:ute)?s?|хв(?:илин\w*)?|час(?:а|ов)?|ч(?=\W|$)|h(?:ours?|rs?)?(?=\W|$)|годин\w*|год(?=\W|$)|"
    r"дн(?:я|ей|ів|і)|день|д(?=\W|$)|days?|d(?=\W|$)|сут(?:ки|ок)|доб\w*|недел\w*|тиж\w*|weeks?)"
)
_DUR = re.compile(rf"(?i)(?<![\d.,])(?P<n>\d{{1,3}})\s*{_UNIT}")
_DUR_LEAD = re.compile(r"(?i)(?:через|за|in|осталось|залишилось|time left|left|длит\w*|триває|within|the next)\s*:?\s*(?:ровно\s*|ещ[её]\s*|рівно\s*)?$")
_WORD_DUR = re.compile(r"(?i)через\s+(?:ровно\s+(?:через\s+)?|рівно\s+)?(?P<w>сутки|добу|час|годину|полчаса|неделю|тиждень|день)\b")
_REL = re.compile(r"(?i)\b(?P<w>сегодня|сьогодні|today|tonight|завтра|tomorrow|послезавтра|післязавтра)\b")
_WD = re.compile(
    r"(?i)(?:\bв[оу]?|\bу|\bon|this)\s+(?:эт\w+\s+|цю\s+|следующ\w+\s+)?(?P<w>понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье|"
    r"понеділок|вівторок|середу|четвер|п.ятницю|суботу|неділю|monday|tuesday|wednesday|thursday|friday|saturday|sunday)"
)
_WD_IDX = [
    ("понед", "monday"), ("вторник", "вівтор", "tuesday"), ("сред", "серед", "wednesday"), ("четвер", "thursday"),
    ("пятн", "п'ятн", "п’ятн", "friday"), ("субб", "субот", "saturday"), ("воскр", "неділ", "sunday"),
]


@dataclass
class Deadline:
    at: datetime
    raw: str
    relative: bool = False  # посчитан от времени публикации, а не назван датой


def _tz(ctx: str, lang: str):
    c = ctx.lower()
    if re.search(r"мск|msk|москв|moscow", c):
        return MSK
    if re.search(r"ки[еї]в|kyiv|kiev|за києвом|eet\b", c):
        return KYIV
    if re.search(r"\b(?:utc|gmt)\s*\+\s*(\d{1,2})", c):
        return timezone(timedelta(hours=int(re.search(r"\b(?:utc|gmt)\s*\+\s*(\d{1,2})", c)[1])))
    if re.search(r"\b(?:utc|gmt)\b", c):
        return UTC
    if re.search(r"\b(?:est|edt|et)\b", c):
        return ZoneInfo("America/New_York")
    if re.search(r"\b(?:pst|pdt|pt)\b", c):
        return ZoneInfo("America/Los_Angeles")
    if re.search(r"\bcet\b", c):
        return ZoneInfo("Europe/Berlin")
    return {"ru": MSK, "uk": KYIV}.get(lang, UTC)


def _time_near(text: str, start: int, end: int) -> tuple[int, int] | None:
    after, before = text[end : end + 45], text[max(0, start - 14) : start]
    m = _TIME_RE.search(after) or _TIME_RE.search(before)
    if m:
        h, mi, ap = int(m["h"]), int(m["mi"]), (m["ap"] or "").lower()
    else:
        m = _HOUR_RE.search(after[:25])
        if not m:
            return None
        h, mi, ap = int(m["h"] or m["h2"]), 0, (m["ap"] or m["ap2"] or "").lower()
    if ap == "pm" and h < 12:
        h += 12
    elif ap == "am" and h == 12:
        h = 0
    return (h, mi) if h < 24 else (23, 59)


def find_deadline(text: str, published: datetime, lang: str = "ru", now: datetime | None = None, edited: bool = False) -> Deadline | None:
    """`text` — после normalize(). Берём только даты, рядом с которыми есть слова про итоги или окончание."""
    now = now or datetime.now(UTC)
    found: list[tuple[int, datetime, str, bool]] = []

    def score(start: int, end: int) -> int:
        before, after = text[max(0, start - 70) : start], text[end : end + 45].split("\n")[0]
        if _START.search(before[-25:]) or _NOT_END.search(before):
            return 0
        s = 0
        if _UNTIL.search(before):
            s = 2
        if any(True for _ in _MARK.finditer(before)):
            s = max(s, 3 if _MARK.search(before.split("\n")[-1]) else 2)
        elif _MARK.search(after):
            s = max(s, 2)
        return s

    def add(day: datetime, start: int, end: int, relative: bool = False, sc: int | None = None):
        sc = score(start, end) if sc is None else sc
        if not sc:
            return
        tm = _time_near(text, start, end)
        ctx = text[max(0, start - 20) : end + 60]
        dt = day.replace(hour=tm[0] if tm else 23, minute=tm[1] if tm else 59, second=0, microsecond=0, tzinfo=_tz(ctx, lang))
        raw = re.sub(r"\s+", " ", text[start : min(len(text), end + (22 if tm else 0))]).strip()
        found.append((sc, dt.astimezone(UTC), raw, relative))

    pub_local = published.astimezone(_tz("", lang))
    for rx in (_DATE_ISO, _DATE_WORD, _DATE_EN, _DATE_NUM):
        for m in rx.finditer(text):
            g = m.groupdict()
            mon = _MONTHS.get(g["mn"].lower()) if g.get("mn") else int(g["m"])
            if not mon or not 1 <= mon <= 12:
                continue
            if rx is _DATE_NUM and not g["y"] and "-" in m[0]:
                continue  # «10-12» чаще диапазон, чем дата
            year = int(g["y"]) if g.get("y") else pub_local.year
            year += 2000 if year < 100 else 0
            try:
                day = datetime(year, mon, int(g["d"]))
                if not g.get("y") and day.date() < pub_local.date() - timedelta(days=2):
                    day = day.replace(year=year + 1)
            except ValueError:
                continue
            add(day, *m.span())
    for m in _REL.finditer(text):
        w = m["w"].lower()
        delta = 2 if w.startswith(("посл", "післяз")) else 1 if w in ("завтра", "tomorrow") else 0
        add(datetime(pub_local.year, pub_local.month, pub_local.day) + timedelta(days=delta), *m.span(), relative=True)
    for m in _WD.finditer(text):
        w = m["w"].lower()
        idx = next(i for i, names in enumerate(_WD_IDX) if w.startswith(names))
        ahead = (idx - pub_local.weekday()) % 7
        sc = score(*m.span())
        add(datetime(pub_local.year, pub_local.month, pub_local.day) + timedelta(days=ahead), *m.span(), relative=True, sc=min(sc, 1))

    # длительности: «осталось 6 д 23 ч», «итоги через 48 часов»
    for m in _DUR.finditer(text):
        before = text[max(0, m.start() - 70) : m.start()]
        if not _DUR_LEAD.search(before):
            continue
        left = bool(re.search(r"(?i)(?:осталось|залишилось|left)\W*$", before))
        if not left and not _MARK.search(before) and not _MARK.search(text[m.end() : m.end() + 45]):
            continue
        total, pos, last = timedelta(), m.start(), m
        while last and last.start() - pos <= 4:
            n, u = int(last["n"]), last["u"].lower()
            total += (
                timedelta(minutes=n) if u.startswith(("мин", "min", "хв"))
                else timedelta(days=n) if u.startswith(("д", "d", "сут", "доб"))
                else timedelta(weeks=n) if u.startswith(("нед", "тиж", "week"))
                else timedelta(hours=n)
            )
            pos = last.end()
            last = _DUR.search(text, pos)
        anchor = now if left and edited else published  # таймер бот переписывает при каждой правке
        found.append((3, anchor + total, re.sub(r"\s+", " ", text[m.start() : pos]).strip(), True))
    for m in _WORD_DUR.finditer(text):
        if _MARK.search(text[max(0, m.start() - 70) : m.end() + 45]):
            d = {"час": 60, "годину": 60, "полчаса": 30, "неделю": 10080, "тиждень": 10080}.get(m["w"].lower(), 1440)
            found.append((3, published + timedelta(minutes=d), m[0], True))

    ok = [f for f in found if published - timedelta(hours=1) <= f[1] <= published + timedelta(days=400)]
    if not ok:
        return None
    best = max(f[0] for f in ok)
    _, at, raw, rel = max((f for f in ok if f[0] == best), key=lambda f: f[1])
    return Deadline(at, raw[:200], rel)
