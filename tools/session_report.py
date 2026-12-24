"""Отчёт о работе поиска: python -m tools.session_report baseline.json > docs/autonomous-session-report.md

baseline.json: {"at": ISO-время начала, "giveaways": N, "mirrors": N, "sources": N}. Все числа берутся из базы.
"""
import json
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from backend.app.db import session_scope
from backend.app.models import EventLog, Giveaway, GiveawayChange, GiveawayMirror, GiveawayPrize, Job, Source, utcnow
from backend.app.services import ready as R

G = Giveaway
MSK = timezone(timedelta(hours=3))


def cell(t) -> str:
    return " ".join(str(t or "неизвестно").replace("|", "/").replace("[", "(").replace("]", ")").split())


def day(d) -> str:
    return d.astimezone(MSK).strftime("%d.%m %H:%M") if d else "неизвестно"


def main(path: str) -> None:
    b = json.load(open(path))
    start = datetime.fromisoformat(b["at"])
    p = print
    with session_scope() as s:
        def n(*c):
            return s.scalar(select(func.count()).select_from(G).where(G.is_demo.is_(False), *c)) or 0

        def of(*t):
            return G.id.in_(select(GiveawayPrize.giveaway_id).where(GiveawayPrize.type.in_(t)))

        new, act = G.found_at >= start, G.status == "active"
        found = R.ready(s)
        games = [g for g in found if g.source.kind == "gamerpower"]
        real = [g for g in found if g.source.kind != "gamerpower"]
        bad = s.scalars(select(G).where(act, G.is_demo.is_(False), G.verdict == "dangerous").order_by(G.found_at.desc())).all()
        scanned = s.scalar(select(func.count()).select_from(Source).where(Source.last_scanned_at >= start))
        broken = s.scalar(select(func.count()).select_from(Source).where(Source.last_scanned_at >= start, Source.last_error.contains("публичной ленты нет")))
        mirrors = s.scalar(select(func.count()).select_from(GiveawayMirror)) - b["mirrors"]
        jobs = Counter(dict(s.execute(select(Job.status, func.count()).where(Job.finished_at >= start).group_by(Job.status)).all()))
        why = Counter(x for g in s.scalars(select(G).where(act, G.is_demo.is_(False))) for x in {q.split(":")[0] for q in R.problems(g)})
        p(f"# Отчёт об автономной работе\n\nНачало {day(start)}, конец {day(utcnow())} (время московское). Числа взяты из базы, в которой работал поиск.\n")
        p("## Статистика\n\n| Показатель | За сессию | Всего в базе |\n|---|---:|---:|")
        ended = G.status.in_(("ended", "results"))
        for label, a, t in (
            ("Конкурсов найдено", n(new), n()), ("Дубликатов: та же публикация в другом канале", mirrors, mirrors + b["mirrors"]),
            ("Завершились", n(ended, G.ended_at >= start), n(ended)), ("Опубликованы итоги", n(G.results_at >= start), n(G.status == "results")),
            ("Удалены организатором", "—", n(G.status == "deleted")),
            ("С Telegram Stars", n(new, of("stars")), n(of("stars"))), ("С NFT", n(new, of("nft")), n(of("nft"))),
            ("С Telegram Gifts", n(new, of("gifts")), n(of("gifts"))), ("С TON", n(new, of("ton")), n(of("ton"))), ("С деньгами", n(new, of("money")), n(of("money"))),
        ):
            p(f"| {label} | {a} | {t} |")
        p("\n| Идут сейчас | Конкурсов |\n|---|---:|")
        for label, v in (
            ("Всего", n(act)), ("Прошли отбор «Готовы к участию»", len(found)), ("из них розыгрыши", len(real)), ("из них бесплатные раздачи игр", len(games)),
            ("Требуют дополнительной проверки", n(act, G.verdict == "review")), ("Недостаточно информации", n(act, G.verdict == "insufficient")), ("Потенциально опасные", len(bad)),
        ):
            p(f"| {label} | {v} |")
        p(f"\nИсточников проверено: {scanned}, из них без открытой ленты (группы, боты; отключены автоматически): {broken}. Новых источников: {s.scalar(select(func.count()).select_from(Source)) - b['sources']}. Задач выполнено: {jobs['done']}, не удалось: {jobs['failed']}. "
          f"Изменений в условиях замечено: {s.scalar(select(func.count()).select_from(GiveawayChange).where(GiveawayChange.at >= start))}.\n")
        p("## Готовы к участию\n\nИзвестны приз, срок и правила, а оплаты, личных данных и подозрительных условий не нашлось. Это не гарантия честности организатора. Шаги по каждому есть на сайте в разделе «Готовы к участию».\n")
        for title, gs in (("Розыгрыши", real), ("Бесплатные раздачи игр", games)):
            p(f"### {title}: {len(gs)}\n\n| Приз | Победителей | До (МСК) | Что сделать | Ссылка |\n|---|---:|---|---|---|")
            for g in gs:
                todo = "; ".join(x["text"] for x in R.steps(g)[1:]) if g.source.kind != "gamerpower" else "По инструкции на странице"
                p(f"| {cell(g.prize_text)[:90]} | {g.winners_count or 'неизвестно'} | {day(g.ends_at)} | {cell(todo.replace('; Сохраните конкурс в избранное, чтобы проверить итоги', '').replace('Сохраните конкурс в избранное, чтобы проверить итоги', 'Условия на странице'))[:300]} | [{cell(g.source.title or g.source.handle)[:30]}]({g.url}) |")
            p()
        p(f"## Подозрительные конкурсы: {len(bad)}\n\nВ них лучше не участвовать.\n\n| Конкурс | Причина | Ссылка |\n|---|---|---|")
        for g in bad:
            p(f"| {cell(g.title)[:80]} | {cell('; '.join(f['label'] for f in g.flags))} | [{cell(g.source.handle)[:30]}]({g.url}) |")
        p("\n## Почему остальные не попали в «Готовы»\n\nУ одного конкурса может быть несколько причин.\n\n| Причина | Конкурсов |\n|---|---:|")
        for k, v in why.most_common():
            p(f"| {cell(k)} | {v} |")
        errs = Counter(cell(e.message)[:140] for e in s.scalars(select(EventLog).where(EventLog.at >= start, EventLog.level.in_(("warning", "error")))))
        p("\n## Ошибки источников\n")
        p("\n".join(f"- {k}" + (f" (×{v})" if v > 1 else "") for k, v in errs.most_common(25)) or "Нет.")


if __name__ == "__main__":
    main(sys.argv[1])
