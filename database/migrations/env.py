from alembic import context

from backend.app import models  # noqa: F401
from backend.app.db import Base, engine

with engine.connect() as conn:
    context.configure(connection=conn, target_metadata=Base.metadata, render_as_batch=conn.dialect.name == "sqlite", compare_type=True)
    with context.begin_transaction():
        context.run_migrations()
