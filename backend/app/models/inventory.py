from sqlalchemy import CheckConstraint, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base


class Inventory(Base):
    __tablename__ = "inventory"
    __table_args__ = (
        CheckConstraint("stock >= 0", name="ck_inventory_stock"),
        CheckConstraint("sold_since_reset >= 0", name="ck_inventory_signal"),
    )

    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), primary_key=True)
    stock: Mapped[int] = mapped_column(default=0)
    sold_since_reset: Mapped[int] = mapped_column(default=0)

    @property
    def weight(self) -> int:
        return 1 + min(4, self.sold_since_reset // 2)
