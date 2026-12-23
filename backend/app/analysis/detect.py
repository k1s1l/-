"""Что это за публикация: конкурс, итоги, выдача приза или просто упоминание."""
import re

from .prizes import CONDITION

CONTEST = re.compile(r"(?i)розыгрыш|разыгр|розіграш|розігр|конкурс|giveaway|раздач|раздаё|раздае|роздач|raffle|sweepstake|лотере|give ?away|giving away|розыгр")
WIN = re.compile(r"(?i)\bвыигра|виграй|\bwin\b|чек на \d+")
CTA = re.compile(
    r"(?i)услови\w* (?:участи|розыгр|конкурс)|условия:|умови|как участвовать|чтобы (?:принять )?участ|для участи|принять участие|участвуй|участвовать|"
    r"щоб взяти участь|як взяти участь|how to (?:enter|join|participate|win)|to enter|enter (?:here|now|to win)|to participate|join the giveaway|участвую"
)
END = re.compile(r"(?i)итоги|результат\w* |призовых мест|победител\w* (?:выбер|объяв|определ|будет|будут)|осталось:|участников:|\d+ победител|среди (?:зрителей|подписчиков)|підсумки|winners? will|\bends?\b|deadline|переможц\w* (?:обер|визнач)")
RESULTS = re.compile(
    r"(?i)(?:итоги|результаты) (?:конкурса|розыгрыша)[^.\n]{0,90}(?:выиграл|победил)|@\w+ · жетон|(?:результаты|итоги) (?:розыгрыша|конкурса|раздачи)(?: ?(?:No|№|#) ?\d+)?\s*(?:[:!]|\n)(?!\s*\W*(?:дата|время|\d{1,2}(?:[.:]\d\d| (?:янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек))|через|завтра|сегодня|в ))|розыгрыш\w* (?:завершен|завершён|окончен|закончен)|розіграш (?:завершено|закінчено)|"
    r"победител(?:ь|и)(?: розыгрыша| конкурса)?\s*:\s*(?:\n|@|\d+[.)]|#|—)|перемож(?:ець|ці)(?: розіграшу)?\s*:\s*(?:\n|@|\d+[.)])|winners?(?: list)?\s*:\s*(?:\n|@|\d+[.)])|giveaway (?:has )?ended|"
    r"поздравля\w+ победител|вітаємо переможц|congrat\w* (?:to )?(?:the |our )?winner|проверить результаты|\(заверш[её]н\)|p\.?s\.? *(?:конкурс )?(?:завершен|завершён|закончен|окончен)"
)
PAYOUT = re.compile(
    r"(?i)победител\w*,? (?:получивш|выигравш|забравш)\w*|(?:получил\w*|забрал\w*|отримал\w*) (?:вчера |сегодня |уже )?(?:свой |свои |свій )?(?:приз|выигрыш|подарок|виграш)|приз\w* (?:выдал\w*|выдан\w*|отправлен\w*|отправил\w*|вручен\w*|видан\w*)|"
    r"(?:выдал\w*|отправил\w*) (?:все |всем )?приз|prizes? (?:has|have) been (?:sent|delivered|paid)|приз выдали"
)
REMINDER = re.compile(r"(?i)^\W*(?:завтра|сегодня|скоро|остал\w+|напомина\w+|ещ[её] есть время|еще успеваешь)[^\n]{0,60}(?:итог|розыгрыш|результат)|в закрепе|в закреп")
NEGATED = re.compile(r"(?i)(?:это )?не (?:является )?(?:розыгрыш|конкурс)\w*[.!]|song contest|конкурс (?:красоты|эссе|на должность|грантов)|scam|мошенни|warning:")


def classify(text: str, buttons: list[str] | None = None) -> str | None:
    """giveaway | results | payout | None"""
    buttons = buttons or []
    # подвал канала («Раздачи · Купить подарки · Чат») есть под каждой новостью и ничего не значит
    head = re.split(r"\n\W*[➖—_=–▬━-]{4,}[^\w\n]*\n", text, maxsplit=1)[0]
    if len(head) >= 60:
        text = head
    first = CONTEST.search(text)
    if first and first.start() > 350 and first.start() > len(text) * 0.5:
        return None  # розыгрыш упомянут вскользь в конце другой новости
    contest, results = bool(CONTEST.search(text)), bool(RESULTS.search(text))
    if not (contest or results or WIN.search(text) or PAYOUT.search(text)):
        return None
    conds = sum(1 for ln in text.split("\n") if CONDITION.search(ln))
    cta = bool(CTA.search(text)) or any(re.search(r"(?i)участв|participate|join|enter", b) for b in buttons)
    if not (contest or results) and not PAYOUT.search(text) and not re.search(r"(?i)чек на \d", text):
        return None  # «win» без слова о розыгрыше — чаще новость или игра
    points = 2 * contest + bool(WIN.search(text)) + 2 * cta + min(conds, 2) + bool(END.search(text)) + bool(re.search(r"🎁|🎉|🏆", text)) - 3 * bool(NEGATED.search(text))
    has_body = contest and (cta or conds >= 1) and len(text) > 70
    if results and not (has_body and points >= 5 and conds):
        return "results"
    if PAYOUT.search(text) and conds < 2 and not cta:
        return "payout"
    if REMINDER.search(text) and conds < 2:
        return None
    if points >= 4 and (cta or conds or END.search(text)):
        return "giveaway"
    return None


def is_finished(text: str) -> bool:
    return bool(RESULTS.search(text))
