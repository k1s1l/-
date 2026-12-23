"""Отдельный процесс сканирования: python -m backend.app.worker (в Docker — свой контейнер)."""
import signal
import threading

from . import logs
from .db import SessionLocal
from .main import migrate
from .services.jobs import Worker
from .services.seed import seed


def main() -> None:
    logs.setup("worker")
    migrate()
    with SessionLocal() as s:
        seed(s)
    stop = threading.Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: stop.set())
    w = Worker()
    w.start()
    stop.wait()
    w.shutdown()


if __name__ == "__main__":
    main()
