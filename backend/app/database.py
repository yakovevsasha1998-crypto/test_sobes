"""PostgreSQL по умолчанию. Явный RETAIL_SQLITE включает локальную игру."""
import os
from collections.abc import Callable
from typing import TypeVar

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import URL, create_engine, event
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Session

from .core.config import Settings


class Base(DeclarativeBase):
    pass


T = TypeVar("T")
sqlite_path = os.environ.get("RETAIL_SQLITE")
if sqlite_path:
    engine = create_engine(URL.create("sqlite", database=sqlite_path), connect_args={"timeout": 20})

    @event.listens_for(engine, "connect")
    def enable_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

else:
    engine = create_async_engine(Settings().database_url, hide_parameters=True, pool_pre_ping=True)
    async_session = async_sessionmaker(engine, expire_on_commit=False)


def local_transaction(work: Callable[[Session], T]) -> T:
    with Session(engine) as session, session.begin():
        # У SQLite нет FOR UPDATE. Берём блокировку до чтения остатков.
        session.connection().exec_driver_sql("BEGIN IMMEDIATE")
        return work(session)


async def atomic(work: Callable[[Session], T]) -> T:
    """Успех фиксирует всю операцию, исключение откатывает её целиком."""
    if sqlite_path:
        return await run_in_threadpool(local_transaction, work)
    async with async_session.begin() as session:
        return await session.run_sync(work)
