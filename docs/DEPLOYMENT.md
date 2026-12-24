# Развёртывание на сервере

Подойдёт VPS с 1 ГБ памяти, Docker и доступом к `t.me`. Проверка: `curl -I https://t.me/s/telegram` должна вернуть 200.

```bash
git clone <адрес репозитория> giveaway-hunter && cd giveaway-hunter
cp .env.example .env
```

В `.env` заполните:

- `ADMIN_TOKEN` и `POSTGRES_PASSWORD`: два разных значения из `openssl rand -hex 24`;
- `DOMAIN` и `PUBLIC_URL=https://<домен>`, если есть домен;
- `TELEGRAM_BOT_TOKEN`, если нужен бот.

## Одной командой

На чистом сервере Ubuntu или Debian вместо ручной настройки: `bash install.sh`. Скрипт проверит порты, память и доступ к Telegram, при необходимости поставит Docker, создаст `.env` и покажет адрес и токен. Если порт 80 или 443 занят, он остановится. Повторный запуск не меняет `.env`.

Без своего домена используется бесплатный адрес вида `1-2-3-4.sslip.io`.

## Запуск

```bash
docker compose up -d --build                                  # сайт на 127.0.0.1:8000
docker compose --profile bot --profile https up -d --build    # ещё бот и HTTPS
```

Для HTTPS направьте A-запись домена на сервер и откройте порты 80 и 443. Сертификат Caddy получит сам.

Без домена откройте сайт через SSH-туннель: `ssh -L 8000:127.0.0.1:8000 user@server`, затем <http://localhost:8000>.

Compose всегда включает `APP_ENV=production`: сайт закрыт токеном `ADMIN_TOKEN`.

| Контейнер | Задача |
|---|---|
| `api` | сайт, API, миграции |
| `worker` | сканирование. Запускайте ровно один |
| `bot` | Telegram-бот, профиль `bot` |
| `db` | PostgreSQL 17 |
| `https` | Caddy, профиль `https` |

## Обслуживание

```bash
docker compose ps                         # состояние
docker compose logs -f worker             # что сканируется
git pull && docker compose up -d --build  # обновление, миграции применятся сами
docker compose exec -T db pg_dump -U hunter hunter | gzip > backup.sql.gz    # копия
```

Смена `ADMIN_TOKEN` завершает все открытые сеансы.
