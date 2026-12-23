import logging
from contextlib import asynccontextmanager

from alembic import command
from alembic.config import Config
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import logs, security
from .api import giveaways, system
from .config import ROOT, get_settings
from .db import SessionLocal
from .services.jobs import Worker
from .services.seed import seed

log = logging.getLogger("hunter")
settings = get_settings()


def migrate() -> None:
    cfg = Config(str(ROOT / "database" / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "database" / "migrations"))
    command.upgrade(cfg, "head")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logs.setup("api")
    migrate()
    with SessionLocal() as s:
        seed(s)
    worker = Worker() if settings.run_worker else None
    if worker:
        worker.start()
    if not settings.admin_token:
        log.warning("ADMIN_TOKEN не задан: доступ открыт. Так можно только на своём компьютере")
    yield
    if worker:
        worker.shutdown()


app = FastAPI(title="Giveaway Hunter", version="1.0.0", lifespan=lifespan, docs_url=None if settings.is_production else "/api/docs", redoc_url=None, openapi_url=None if settings.is_production else "/api/openapi.json")
app.middleware("http")(security.guard)
if settings.cors_origins:
    app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",")], allow_credentials=True, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["content-type", "authorization"])
app.include_router(system.public)
app.include_router(system.router)
app.include_router(giveaways.router)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    log.error("Необработанная ошибка %s %s", request.method, request.url.path, exc_info=exc)
    return JSONResponse({"detail": "Внутренняя ошибка сервера"}, 500)


DIST = ROOT / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse({"detail": "Не найдено"}, 404)
        f = (DIST / path).resolve()
        if path and f.is_file() and f.is_relative_to(DIST.resolve()):
            return FileResponse(f)
        return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})
