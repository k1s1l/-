import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
_tmp = tempfile.mkdtemp(prefix="gh-test-")
# DATABASE_URL можно передать снаружи: так те же тесты прогоняются на PostgreSQL
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_tmp}/test.db")
os.environ.update(DATA_DIR=_tmp, RUN_WORKER="false", ADMIN_TOKEN="", APP_ENV="development", RATE_LIMIT_PER_MINUTE="100000", TELEGRAM_BOT_TOKEN="", TELEGRAM_API_BASE="")

import pytest  # noqa: E402

from backend.app.db import Base, SessionLocal, engine  # noqa: E402
from backend.app.main import migrate  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema():
    migrate()  # проверяет и саму миграцию


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    from backend.app.sources import http

    def no_network(*a, **k):
        raise AssertionError("Тест обратился в сеть")

    monkeypatch.setattr(http, "request", no_network)
    yield
    with engine.begin() as c:
        for t in reversed(Base.metadata.sorted_tables):
            c.execute(t.delete())


@pytest.fixture
def db():
    with SessionLocal() as s:
        yield s


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    from backend.app.main import app
    return TestClient(app)  # без контекста: воркер и сид в тестах не нужны
