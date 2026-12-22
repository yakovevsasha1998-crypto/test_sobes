from sqlalchemy import String, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base


class Product(Base):
    __tablename__ = 'products'

    __table_args__ = (
        CheckConstraint('cost > 0', name='ck_products_cost_positive'),
        CheckConstraint('price > 0', name='ck_products_price_positive'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    supplier: Mapped[str] = mapped_column(String(100))
    cost: Mapped[int]
    price: Mapped[int]
