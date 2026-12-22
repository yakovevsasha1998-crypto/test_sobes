import asyncio

from alembic import context

from app import models
from app.database import Base, engine, sqlite_path


def migrate(connection=None):
    context.configure(
        connection=connection, url=engine.url, target_metadata=Base.metadata,
        literal_binds=connection is None, compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


async def online():
    try:
        async with engine.connect() as conn:
            await conn.run_sync(migrate)
    finally:
        await engine.dispose()


if context.is_offline_mode():
    migrate()
elif sqlite_path:
    with engine.connect() as conn:
        migrate(conn)
else:
    asyncio.run(online())
