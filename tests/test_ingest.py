from datetime import timedelta

from sqlalchemy import func, select

from backend.app.analysis.analyze import RawPost
from backend.app.models import Evidence, Giveaway, GiveawayChange, GiveawayMirror, Job, Notification, Source, utcnow
from backend.app.services import ingest as I
from backend.app.services import jobs
from backend.app.sources import http, telegram

TEXT = "Розыгрыш {n} звёзд для подписчиков нашего канала\nУсловия участия:\n1. Подписаться на @some_channel\n2. Нажать «Участвовать»\nПобедителей: 3\nИтоги {d} в 18:00 МСК\nУчастников: {c}"


def post(num=1, ch="chan_a", n=100, days=2, c=5, hours_ago=1, **kw):
    d = (utcnow() + timedelta(days=days)).strftime("%d.%m.%Y")
    kw.setdefault("text", TEXT.format(n=n, d=d, c=c))
    return RawPost("telegram", ch, f"https://t.me/{ch}/{num}", published_at=utcnow() - timedelta(hours=hours_ago), **kw)


def src(db, h="chan_a"):
    return I.get_source(db, "telegram", h)[0]


def test_new_then_same_then_changed(db):
    s = src(db)
    assert I.ingest(db, post(), s) == "new"
    assert I.ingest(db, post(c=900), s) == "updated"  # вырос только счётчик участников
    g = db.scalar(select(Giveaway))
    assert g.participants == 900 and not g.changes
    I.ingest(db, post(n=500, days=5), s)
    db.expire_all()
    g = db.scalar(select(Giveaway))
    assert g.prize_text == "500 Stars"
    fields = set(db.scalars(select(GiveawayChange.field)))
    assert {"prize", "ends_at"} <= fields
    assert set(db.scalars(select(Notification.event))) == {"stars", "changed"}


def test_crosspost_is_mirror(db):
    I.ingest(db, post(), src(db))
    assert I.ingest(db, post(7, "chan_b"), src(db, "chan_b")) == "duplicate"
    assert I.ingest(db, post(7, "chan_b"), src(db, "chan_b")) == "duplicate"
    assert db.scalar(select(func.count()).select_from(Giveaway)) == 1
    assert db.scalar(select(func.count()).select_from(GiveawayMirror)) == 1


def test_different_giveaways_are_not_merged(db):
    s = src(db)
    I.ingest(db, post(1, n=100), s)
    assert I.ingest(db, post(2, n=700), s) == "new"


def test_expire_then_results_by_reply(db):
    s = src(db)
    I.ingest(db, post(), s)
    g = db.scalar(select(Giveaway))
    I.expire(db, g.ends_at + timedelta(minutes=1))
    assert g.status == "ended" and g.ended_at
    r = post(2, text="🎉 Результаты розыгрыша:\n#1 » flame\nПроверить результаты", hours_ago=0, reply_to="https://t.me/Chan_A/1")
    assert I.ingest(db, r, s) == "results"
    assert (g.status, g.results_url) == ("results", "https://t.me/chan_a/2")
    I.ingest(db, r, s)
    assert s.results_seen == 1 and db.scalar(select(func.count()).select_from(Evidence)) == 1


def test_old_posts_skipped(db):
    assert I.ingest(db, post(days=-80, hours_ago=24 * 90), src(db)) == "skip"


def test_ending_notification_once(db):
    I.ingest(db, post(hours_ago=20), src(db))
    g = db.scalar(select(Giveaway))
    for _ in range(2):
        I.expire(db, g.ends_at - timedelta(hours=1))
        db.flush()
    assert db.scalar(select(func.count()).select_from(Notification).where(Notification.event == "ending")) == 1


def test_recheck_marks_deleted(db, monkeypatch):
    I.ingest(db, post(), src(db))
    db.commit()
    gid = db.scalar(select(Giveaway.id))
    monkeypatch.setattr(telegram, "fetch_post", lambda url: None)
    jobs.recheck(gid)
    db.expire_all()
    assert db.get(Giveaway, gid).status == "deleted"


def test_scan_job_retries_and_source_backoff(db, monkeypatch):
    s = src(db)
    db.commit()
    jobs.enqueue(db, "scan_source", {"source_id": s.id}, key="scan:1")
    assert not jobs.enqueue(db, "scan_source", {"source_id": s.id}, key="scan:1")  # дубль в очередь не попадает
    db.commit()

    def limited(*a, **k):
        raise http.RateLimited(30)

    monkeypatch.setattr(telegram, "fetch_channel", limited)
    assert jobs.run_one()
    db.expire_all()
    j = db.scalar(select(Job))
    assert j.status == "pending" and j.run_after > utcnow() and "подождать" in j.error
    assert db.get(Source, s.id).error_count == 1 and db.get(Source, s.id).next_scan_at > utcnow()


def test_full_scan(db, monkeypatch):
    s = src(db)
    db.commit()
    page = telegram.ChannelPage("chan_a", "Канал", subscribers=9000, posts=[post(), post(2, text="Просто новость")])
    monkeypatch.setattr(telegram, "fetch_channel", lambda h, **k: page)
    jobs.scan_source(s.id)
    db.expire_all()
    s = db.get(Source, s.id)
    assert (s.subscribers, s.title, s.last_error) == (9000, "Канал", None) and s.next_scan_at > utcnow()
    assert db.scalar(select(func.count()).select_from(Giveaway)) == 1
    assert db.scalar(select(Source).where(Source.handle == "some_channel")).origin == "discovered"


def test_tick_and_expire_run(db):
    src(db)
    I.ingest(db, post(), src(db))
    db.commit()
    jobs.tick()
    jobs.expire_job()
    assert db.scalar(select(func.count()).select_from(Job)) >= 1


def test_long_queries_leave_threads_for_feeds(db):
    for i in range(4):
        jobs.enqueue(db, "run_query", {"query_id": i}, key=f"q{i}", priority=1)
    jobs.enqueue(db, "scan_source", {"source_id": 1}, key="s1", priority=9)
    db.commit()
    assert [jobs._claim()[1] for _ in range(3)] == ["run_query", "run_query", "scan_source"]
    assert jobs._claim() is None
