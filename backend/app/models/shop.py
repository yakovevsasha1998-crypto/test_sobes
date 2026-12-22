from sqlalchemy import BigInteger, CheckConstraint, String
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base


class Shop(Base):
    __tablename__ = "shops"
    __table_args__ = (
        CheckConstraint("balance >= 0 AND day >= 1", name="ck_shops_cash_day"),
        CheckConstraint("level BETWEEN 1 AND 3", name="ck_shops_level"),
        CheckConstraint("threshold >= 0 AND batch > 0", name="ck_shops_rule"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    balance: Mapped[int] = mapped_column(BigInteger, default=1000)
    day: Mapped[int] = mapped_column(default=1)
    level: Mapped[int] = mapped_column(default=1)
    auto_order: Mapped[bool] = mapped_column(default=False)
    threshold: Mapped[int] = mapped_column(default=2)
    batch: Mapped[int] = mapped_column(default=5)
    # Очередь живого прилавка не меняется при перезагрузке страницы.
    customer_index: Mapped[int] = mapped_column(default=0)
