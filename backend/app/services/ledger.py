"""Журнал — источник итогов. Для сверки касса и склад хранятся отдельно."""
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..models import Product, Shop, Transaction as Tx


def totals(db: Session, shop: Shop, start: int = 1, end: int | None = None) -> dict:
    by_kind = dict(db.execute(
        select(Tx.kind, func.sum(Tx.delta))
        .where(Tx.shop_id == shop.id, Tx.day.between(start, end or shop.day))
        .group_by(Tx.kind)
    ).all())
    revenue = int(by_kind.get("sale", 0))
    expenses = -int(by_kind.get("purchase", 0))
    withdrawn = -int(by_kind.get("withdrawal", 0))
    transfers = int(by_kind.get("transfer_in", 0) + by_kind.get("transfer_out", 0))
    return dict(revenue=revenue, expenses=expenses, withdrawn=withdrawn,
                transfers=transfers, net=revenue - expenses,
                change=revenue - expenses - withdrawn + transfers)


def entry(tx: Tx) -> dict:
    return {col.name: getattr(tx, col.name) for col in Tx.__table__.columns}


def recent(db: Session, shop_id: int) -> list:
    query = select(Tx).where(Tx.shop_id == shop_id).order_by(Tx.id.desc()).limit(6)
    return [entry(row) for row in db.scalars(query)]


def history(db, shop, start, end, page, kind, query, source):
    end = end or shop.day
    period = totals(db, shop, start, end)
    opening = (1000 if shop.id == 1 else 0)
    if start > 1:
        opening += totals(db, shop, 1, start - 1)["change"]
    closing = opening + period["change"]
    # Сверяем весь период, даже если на экране только одна страница продаж.
    actual = db.scalar(select(Tx.cash_after).where(
        Tx.shop_id == shop.id, Tx.day <= end).order_by(Tx.id.desc()).limit(1))
    if actual is None:
        actual = 1000 if shop.id == 1 else 0
    if end >= shop.day:
        actual = shop.balance
    conditions = [Tx.shop_id == shop.id, Tx.day.between(start, end)]
    if kind:
        conditions.append(Tx.kind == kind)
    if source:
        conditions.append(Tx.source == source)
    if query:
        ids = [p.id for p in db.scalars(select(Product))
               if query.casefold() in p.name.casefold()]
        conditions.append(Tx.product_id.in_(ids))
    size = 6
    count = db.scalar(select(func.count()).select_from(Tx).where(*conditions))
    pages = max(1, (count + size - 1) // size)
    page = min(page, pages)
    rows = db.scalars(select(Tx).where(*conditions).order_by(Tx.id.desc())
                      .offset((page - 1) * size).limit(size))
    return dict(operations=[entry(row) for row in rows], page=page, pages=pages,
                count=count, start=start, end=end, opening=opening, closing=closing,
                balanced=closing == actual, **period)


def expected_stock(db: Session, shop_id: int) -> dict:
    units = case((Tx.kind == "purchase", Tx.quantity), else_=-Tx.quantity)
    return dict(db.execute(select(Tx.product_id, func.sum(units))
                           .where(Tx.shop_id == shop_id, Tx.product_id.is_not(None))
                           .group_by(Tx.product_id)).all())
