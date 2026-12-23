# Установка и запуск

## Требования

Python 3.12+ (проверено на 3.13), Node.js 22+. PostgreSQL необязателен: без него база лежит в `data/hunter.db` (SQLite).

## Локально

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
.venv/bin/uvicorn backend.app.main:app --port 8000
```

В Windows вместо `.venv/bin/` пишите `.venv\Scripts\`.

Таблицы создаются при старте. Один процесс отдаёт сайт, API и сканирует источники. В режиме `development` входа нет, поэтому не открывайте этот порт наружу.

Настройки: `cp .env.example .env`, описание каждой строки внутри файла.

## Разработка интерфейса

```bash
npm --prefix frontend run dev   # http://localhost:5173, запросы к API идут на :8000
```

## Бот

```bash
.venv/bin/python -m bot.main
```

Подробно: [TELEGRAM_BOT.md](TELEGRAM_BOT.md).

## Своя PostgreSQL

В `.env`: `DATABASE_URL=postgresql+psycopg://user:pass@host:5432/hunter`. Миграции применятся при старте. Вручную: `.venv/bin/alembic -c database/alembic.ini upgrade head`.

## Тесты

```bash
.venv/bin/pip install -r backend/requirements-dev.txt
.venv/bin/python -m pytest tests                 # анализ, источники, база, API, бот
TEST_DATABASE_URL=postgresql+psycopg://… .venv/bin/python -m pytest tests   # то же на PostgreSQL; база будет очищена
node tests/ui_smoke.js http://127.0.0.1:8000     # интерфейс в Chromium, нужен Playwright
```

`ui_smoke.js` запускайте на отдельной базе с DEMO-записями: он добавляет и удаляет запрос и меняет избранное.

## DEMO-данные

```bash
.venv/bin/python -m backend.app.demo          # добавить
.venv/bin/python -m backend.app.demo --clear  # удалить
```

Такие записи помечены плашкой DEMO и не входят в счётчики и статистику.

## Если что-то не работает

| Признак | Причина |
|---|---|
| Вместо сайта ответ 404 | не выполнен `npm --prefix frontend run build` |
| Конкурсы не появляются | раздел «Источники» → «С ошибками»; журнал в «Настройках» и `data/logs/` |
| t.me недоступен | сервер или провайдер блокирует Telegram: нужен хостинг, откуда открывается `https://t.me/s/telegram` |
| После входа снова просят токен | сайт открыт по `http://` не с localhost: включите HTTPS |
