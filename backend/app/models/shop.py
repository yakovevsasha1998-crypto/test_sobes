from sqlalchemy import String, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column
from ..database import Base

class Shop(Base):
    __tablename__ = 'shops'

    __table_args__ = (
        CheckConstraint('balance >= 0'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    balance: Mapped[int] = mapped_column(default=1000)
    day: Mapped[int] = mapped_column(default=1)