from sqlalchemy import ForeignKey, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base

class Inventory(Base):
    __tablename__ = "inventory"

    __table_args__ = (
        CheckConstraint('stock >= 0'),
    )

    shop_id: Mapped[int] = mapped_column(ForeignKey("shop.id"),primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"),primary_key=True)
    stock: Mapped[int] = mapped_column(default=0)