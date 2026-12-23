"""Настройки приложения. Всё секретное приходит только из окружения / .env."""
from functools import lru_cache
from pathlib import Path

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore", env_ignore_empty=True)

    app_env: str = "development"  # development | production
    database_url: str = f"sqlite:///{ROOT / 'data' / 'hunter.db'}"
    data_dir: Path = ROOT / "data"
    admin_token: str = ""
    cors_origins: str = ""
    cookie_secure: bool = True  # действует только в production
    rate_limit_per_minute: int = 300

    run_worker: bool = True
    worker_threads: int = Field(4, ge=1, le=16)
    user_agent: str = "Mozilla/5.0 (compatible; GiveawayHunter/1.0)"

    telegram_bot_token: str = ""
    telegram_bot_username: str = ""
    telegram_api_base: str = ""  # свой Bot API сервер или локальный эмулятор
    public_url: str = ""

    reddit_client_id: str = ""
    reddit_client_secret: str = ""
    youtube_api_key: str = ""
    brave_api_key: str = ""

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"

    @model_validator(mode="after")
    def _check(self):
        if self.is_production and len(self.admin_token) < 16:
            raise ValueError("В production задайте ADMIN_TOKEN длиной не менее 16 символов")
        return self


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    s.data_dir.mkdir(parents=True, exist_ok=True)
    return s
