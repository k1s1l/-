"""Нормализация текста публикаций."""
import hashlib
import re
import unicodedata

_KEYCAP = re.compile(r"([0-9])\ufe0f?\u20e3")
_MEDALS = {"🥇": "1) ", "🥈": "2) ", "🥉": "3) ", "🔟": "10) "}
_ZW = re.compile(r"[\u200b-\u200f\u2060\ufeff\u00ad]")
EMOJI = re.compile(
    "[\U0001f000-\U0001faff\u2600-\u27bf\u2b00-\u2bff\u2300-\u23ff\u25a0-\u25ff\u2190-\u21ff\u3030\ufe0f\u20e3\U000e0020-\U000e007f]+"
)


def normalize(text: str) -> str:
    """Приводит «красивые» шрифты, эмодзи-цифры и пробелы к обычному виду, строки сохраняет."""
    text = _KEYCAP.sub(r"\1) ", text)
    for k, v in _MEDALS.items():
        text = text.replace(k, v)
    text = text.replace("™", "")
    text = unicodedata.normalize("NFKC", text)
    text = _ZW.sub("", text)
    lines = [re.sub(r"[^\S\n]+", " ", ln).strip() for ln in text.split("\n")]
    # «1) ) 2)» → «12) »: эмодзи-цифры, стоявшие подряд
    lines = [re.sub(r"^(\d)\) (\d)\) ", r"\1\2) ", ln) for ln in lines]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


_VOLATILE = re.compile(
    r"(?im)^.*(?:участник\w*|участвует|учасник\w*|participants|entries|осталось|залишилось|time left|дата розыгрыша).{0,60}$"
)
_RESULT_BLOCK = re.compile(
    r"(?ims)^\W*(?:🏆|🎉)?\W*(?:победител[ьи](?: розыгрыша| конкурса)?|переможц[іь]\w*|winners?(?: list)?)\s*:\s*$.*|"
    r"^\W*(?:победители|переможці|winners)(?: розыгрыша| конкурса)?\s*:\s*\n.*"
)


def strip_winners(text: str) -> str:
    """Имена победителей — персональные данные: в базу они не попадают."""
    return _RESULT_BLOCK.sub("[Список победителей опубликован в оригинале]", text).strip()


def comparable(text: str) -> str:
    """Текст без счётчиков участников и таймеров — для сравнения и дедупликации."""
    t = _VOLATILE.sub("", strip_winners(normalize(text)))
    t = EMOJI.sub(" ", t).lower()
    return re.sub(r"[^\w@#]+", " ", t).strip()


def text_hash(text: str) -> str:
    return hashlib.sha256(comparable(text).encode()).hexdigest()


def shingles(text: str, n: int = 3) -> set[str]:
    w = comparable(text).split()
    return {" ".join(w[i : i + n]) for i in range(max(1, len(w) - n + 1))}


def similarity(a: set[str], b: set[str]) -> float:
    return len(a & b) / len(a | b) if a and b else 0.0


def detect_language(text: str) -> str:
    low = text.lower()
    cyr = len(re.findall(r"[а-яёіїєґ]", low))
    lat = len(re.findall(r"[a-z]", low))
    if cyr > lat * 0.4 and cyr > 10:
        uk = len(re.findall(r"[іїєґ]", low))
        ru = len(re.findall(r"[ыэёъ]", low))
        return "uk" if uk > ru else "ru"
    return "en"


def clean_line(line: str) -> str:
    s = EMOJI.sub(" ", line)
    s = re.sub(r"^[\s\W_]+(?=[\w@#$€₽₴«\"(])", "", s)
    return re.sub(r"\s+", " ", s).strip(" \t-–—•・|")


def strip_footer(text: str) -> str:
    """Подвал канала («Раздачи · Купить звёзды · Чат») есть под каждой новостью и ничего не значит."""
    head = re.split(r"\n\W*[➖—_=–▬━-]{4,}[^\w\n]*\n", text, maxsplit=1)[0]
    return head if len(head) >= 60 else text


def make_title(text: str) -> str:
    parts: list[str] = []
    for raw in text.split("\n"):
        ln = re.sub(r"^(?:\d{1,2}[).]|при(?:з|зы|зовой фонд)\s*:|prizes?\s*:)\s*", "", clean_line(raw), flags=re.I)
        if len(re.findall(r"\w", ln)) < 3 or ln.startswith("http"):
            continue
        parts.append(ln)
        if len(" ".join(parts)) >= 22:
            break
    title = " — ".join(parts[:2]) if parts else "Розыгрыш без названия"
    first = re.split(r"(?<=[.!?])\s+(?=\S)", title)[0]
    if 22 <= len(first) < len(title):
        title = first
    return title if len(title) <= 130 else title[:127].rsplit(" ", 1)[0] + "…"
