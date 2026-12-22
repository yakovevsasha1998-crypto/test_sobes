from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base


class Transaction(Base):
    """Одна строка соответствует одному изменению кассы конкретной точки."""
    __tablename__ = "transactions"
    __table_args__ = (
        Index("ix_shop_ledger", "shop_id", "id"),
        Index("ix_shop_period", "shop_id", "day"),
        CheckConstraint("cash_after >= 0 AND day > 0", name="ck_tx_balance"),
        CheckConstraint(
            "(kind IN ('purchase', 'sale') AND product_id IS NOT NULL "
            "AND quantity > 0 AND unit_price > 0 AND stock_after IS NOT NULL AND stock_after >= 0 "
            "AND delta = CASE WHEN kind = 'sale' THEN 1 ELSE -1 END * quantity * unit_price) "
            "OR (kind IN ('withdrawal','transfer_out','transfer_in') AND product_id IS NULL "
            "AND stock_after IS NULL AND quantity = 0 AND unit_price = 0 "
            "AND CASE WHEN kind = 'transfer_in' THEN delta ELSE -delta END > 0)",
            name="ck_tx_movement",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"))
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"))
    kind: Mapped[str] = mapped_column(String(20))
    day: Mapped[int]
    quantity: Mapped[int]
    unit_price: Mapped[int] = mapped_column(BigInteger)
    delta: Mapped[int] = mapped_column(BigInteger)
    cash_after: Mapped[int] = mapped_column(BigInteger)
    stock_after: Mapped[int | None]
    source: Mapped[str] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(String(180))
