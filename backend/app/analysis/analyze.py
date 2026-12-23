"""Публикация → структурированный конкурс."""
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime

from . import dates, detect, prizes, risk
from . import text as T
from .prizes import CONDITION, Prize


@dataclass
class RawPost:
    kind: str
    handle: str
    url: str
    text: str
    published_at: datetime
    title: str | None = None
    author: str | None = None
    links: list[tuple[str, str]] = field(default_factory=list)  # (подпись, адрес)
    buttons: list[str] = field(default_factory=list)
    image_url: str | None = None
    views: int | None = None
    edited: bool = False
    reply_to: str | None = None
    forwarded_from: str | None = None
    language: str | None = None
    # структурированные данные источника (например, GamerPower) важнее разбора текста
    structured: dict = field(default_factory=dict)


@dataclass
class Analysis:
    kind: str
    title: str = ""
    description: str = ""
    language: str = "ru"
    topic: str = "other"
    prize_type: str = "other"
    prizes: list[Prize] = field(default_factory=list)
    prize_text: str | None = None
    winners_count: int | None = None
    participants: int | None = None
    ends_at: datetime | None = None
    ends_raw: str | None = None
    ends_relative: bool = False
    conditions: list[str] = field(default_factory=list)
    required_subs: list[str] = field(default_factory=list)
    extra_actions: list[str] = field(default_factory=list)
    winner_method: str | None = None
    flags: list[dict] = field(default_factory=list)
    transparency: int = 0
    finished: bool = False
    text_hash: str = ""


TOPICS = {
    "crypto": r"крипт|crypto|\bton\b|блокчейн|blockchain|\bnft\b|airdrop|bitcoin|биткоин|usdt|трейд|web3|токен",
    "games": r"\bигр[аыуе]|игров|\bgames?\b|gaming|геймер|steam|standoff|стендофф|brawl|roblox|minecraft|cs2|csgo|dota|genshin|playstation|xbox|скин",
    "it": r"\bit\b|программир|разработ|нейросет|\bai\b|\bии\b|гаджет|технолог|софт|software|developer|python",
    "business": r"бизнес|маркетинг|предприним|финанс|инвест|вклад|банк|business|marketing",
    "sport": r"спорт|футбол|хоккей|\bufc\b|баскетбол|матч|sport|football|soccer|fitness|фитнес",
    "shop": r"магазин|скидк|промокод|доставк|shop|store|маркет|бренд",
    "fun": r"музык|кино|фильм|концерт|вечеринк|юмор|мем|movie|music|book|книг|party",
    "blogger": r"блогер|стрим|stream|youtube|twitch|tiktok|тикток|ютуб|влог",
    "telegram": r"telegram|телеграм|тг[\s-]?зв|\bstars\b|зв[её]зд",
}
_TOPIC_RX = {k: re.compile(rf"(?i){v}") for k, v in TOPICS.items()}
_KIND = [
    ("subscribe", re.compile(r"(?i)подпи[сш]|підпи[сш]|subscribe|\bfollow\b|\bjoin\b|подписчик")),
    ("repost", re.compile(r"(?i)репост|перешл|переслать|поделит|отправ\w* пост|repost|retweet|share")),
    ("comment", re.compile(r"(?i)коммент|комент|напи(?:сать|ши)|comment")),
    ("reaction", re.compile(r"(?i)реакц|реакт|лайк|вподоб|\blike\b|upvote")),
    ("boost", re.compile(r"(?i)буст|голос(?:уй)? за|boost")),
    ("invite", re.compile(r"(?i)пригласи|приглаша|запроси|invite|реферал|tag ")),
    ("bot", re.compile(r"(?i)запусти\w* .{0,25}бот|start the bot")),
    ("register", re.compile(r"(?i)регистр|зареєстр|sign ?up|register")),
    ("purchase", re.compile(r"(?i)куп(?:и|ить|ите)\b|покупк|пополн|депозит|deposit|закупа")),
    ("task", re.compile(r"(?i)задани|завдан|task")),
]
ACTION_LABELS = {
    "repost": "Репост", "comment": "Комментарий", "reaction": "Реакция или лайк", "boost": "Буст канала", "invite": "Приглашение друзей",
    "bot": "Запуск бота", "register": "Регистрация", "purchase": "Покупка или депозит", "task": "Задания",
}
_METHODS = [
    ("Случайный выбор (бот или рандомайзер)", re.compile(r"(?i)случайн|рандом|random|выбер\w* бот|бот (?:сам )?выбер|випадков|raffle|\bdrawn?\b|лототрон")),
    ("По действиям участников (комментарий, задание, активность)", re.compile(r"(?i)лучш\w+ (?:коммент|работ|ответ|видео)|сам\w+ активн|найкращ|best (?:comment|entry|answer)|больше всего (?:реакц|лайк|приглаш|балл)|топ[\s-]?\d+ (?:участник|по)")),
    ("Кто первый", re.compile(r"(?i)перв(?:ые|ым|ых) \d+|кто первый|first \d+ (?:people|users|to)|перші \d+")),
]
_TG_LINK = re.compile(r"(?i)^(?:https?://)?(?:t|telegram)\.me/(?:s/)?(\+[\w-]+|joinchat/[\w-]+|[a-z]\w{3,31})(?:/\d+)?/?(?:\?.*)?$")
_HANDLE = re.compile(r"(?<![\w@./])@([A-Za-z]\w{3,31})")
SERVICE = {"share", "joinchat", "addstickers", "addemoji", "proxy", "boost", "nft", "premium", "addlist", "giftcode", "iv", "login", "gmail", "mail"}


def tg_name(url: str) -> str | None:
    m = _TG_LINK.match(url.strip())
    return m[1] if m and m[1].lower() not in SERVICE else None


def _conditions(text: str, links: list[tuple[str, str]]):
    conds, subs, actions = [], [], []
    by_label = [(T.normalize(lbl).strip(), url) for lbl, url in links if lbl.strip()]
    sub_zone = 0
    for ln in text.split("\n"):
        if not ln.strip():
            continue
        clean = T.clean_line(ln)
        hit = bool(CONDITION.search(ln))
        if hit and 3 < len(clean) and not re.search(r"(?i)участников:|p\.s", ln):
            conds.append(re.sub(r"^\d{1,2}[).]\s*", "", clean)[:220])
        is_sub = bool(_KIND[0][1].search(ln))
        if is_sub:
            sub_zone = 8
        elif sub_zone:
            sub_zone -= 1
        refs = [h for h in _HANDLE.findall(ln)]
        bare = bool(re.fullmatch(r"[\W\d_]*(?:(?:https?://)?t\.me/\S+|@\w+|.{1,40})[\W_]*", ln))
        for lbl, url in by_label:
            if lbl in ln and (n := tg_name(url)):
                refs.append(n if not n.startswith(("+", "joinchat")) else f"{lbl} (закрытая ссылка)")
        refs += [n for u in re.findall(r"(?i)(?:https?://)?t\.me/[\w+/-]+", ln) if (n := tg_name(u)) and not n.startswith(("+", "joinchat"))]
        if is_sub or (sub_zone and bare and refs and not re.search(r"(?i)участ|результат|smotret|смотр", ln)):
            for r in refs:
                name = r if " " in r else f"@{r}"
                if not r.lower().endswith("bot") and name.lower() not in {s.lower() for s in subs}:
                    subs.append(name)
        if hit:
            for code, rx in _KIND[1:]:
                if rx.search(ln) and ACTION_LABELS[code] not in actions:
                    actions.append(ACTION_LABELS[code])
    return list(dict.fromkeys(conds))[:12], subs[:20], actions


def topic_of(text: str, hint: str = "") -> str:
    hay = f"{hint} {hint} {text}"
    scores = {k: len(rx.findall(hay)) for k, rx in _TOPIC_RX.items()}
    scores["telegram"] *= 0.5  # упоминание Telegram есть почти везде
    best = max(scores, key=scores.get)
    return best if scores[best] >= 1 else "other"


def analyze(post: RawPost, source_hint: str = "", now: datetime | None = None) -> Analysis | None:
    now = now or datetime.now(UTC)
    text = T.normalize(post.text)
    st = post.structured
    kind = "giveaway" if st else detect.classify(text, post.buttons)
    if kind is None:
        return None
    if kind != "giveaway":
        return Analysis(kind=kind)

    lang = post.language if post.language in ("ru", "uk", "en") else T.detect_language(text)
    body = T.strip_winners(text)
    info = prizes.extract(body, on_telegram=post.kind == "telegram")
    dl = None if "ends_at" in st else dates.find_deadline(text, post.published_at, lang, now, post.edited)
    if not st and info.text is None and dl is None:
        return None  # ни приза, ни срока — это упоминание или реклама, а не конкурс
    conds, subs, actions = _conditions(body, post.links)
    if not st and dl is None and not conds and not detect.CTA.search(text):
        return None
    if "conditions" in st:
        conds, subs, actions = st["conditions"], [], actions
    method = next((label for label, rx in _METHODS if rx.search(text)), None)
    title = (post.title or T.make_title(body))[:300]
    if "prizes" in st:
        info.prizes, info.winners = st["prizes"], st.get("winners")
    m = re.search(r"(?i)(?:участников|учасників|participants|entries)\s*:\s*([\d\s,]+)", text)
    a = Analysis(
        kind="giveaway", title=title, description=body, language=lang, topic=st.get("topic") or topic_of(text, source_hint),
        prize_type=prizes.primary_type(info.prizes, title), prizes=info.prizes, prize_text=info.text, winners_count=info.winners,
        participants=int(d) if m and (d := re.sub(r"\D", "", m[1])) and len(d) < 9 else None,
        ends_at=st["ends_at"] if "ends_at" in st else dl.at if dl else None,
        ends_raw=st.get("ends_raw") if st else dl.raw if dl else None, ends_relative=bool(dl and dl.relative),
        conditions=conds, required_subs=subs, extra_actions=actions, winner_method=st.get("method") or method,
        flags=risk.find_flags(text, [u for _, u in post.links]), finished=detect.is_finished(text), text_hash=T.text_hash(text),
    )
    a.transparency = risk.transparency(
        ends=a.ends_at is not None, winners=a.winners_count is not None, prize=a.prize_text is not None,
        conditions=bool(conds), method=a.winner_method is not None, subs_or_actions=bool(subs or actions),
    )
    return a
