import logging
import re
from logging.handlers import RotatingFileHandler

from .config import get_settings

SECRET = re.compile(r"(\d{6,12}:[\w-]{30,}|(?<=key=)[\w-]{10,}|(?<=Bearer )[\w.-]+)")


class Redact(logging.Filter):
    """Токены не должны попадать в логи, даже внутри URL и текстов ошибок."""

    def filter(self, record: logging.LogRecord) -> bool:
        msg = record.getMessage()
        if SECRET.search(msg):
            record.msg, record.args = SECRET.sub("***", msg), ()
        return True


def setup(name: str) -> None:
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
    folder = get_settings().data_dir / "logs"
    folder.mkdir(parents=True, exist_ok=True)
    root = logging.getLogger()
    root.handlers.clear()
    for h in (logging.StreamHandler(), RotatingFileHandler(folder / f"{name}.log", maxBytes=5_000_000, backupCount=3, encoding="utf-8")):
        h.setFormatter(fmt)
        h.addFilter(Redact())
        root.addHandler(h)
    root.setLevel(logging.INFO)
    for noisy in ("httpx", "httpcore", "apscheduler", "alembic"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
