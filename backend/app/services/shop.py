"""Одна операция игры выполняется внутри одной транзакции БД."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Inventory, Product, Shop, Transaction
from .ledger import expected_stock, recent, totals

QUEUE = [("Анна", 1, 2), ("Павел", 2, 1), ("Лена", 3, 2), ("Марк", 4, 3)]
LEVELS = {1: "Ларёк", 2: "Магазин", 3: "Сеть"}


def conflict(message):
    raise HTTPException(409, message)


class Counter:
    def __init__(self, db: Session, shop_id: int):
        self.db = db
        # Один замок на точку защищает и деньги, и все её товары.
        self.shop = db.scalar(select(Shop).where(Shop.id == shop_id).with_for_update())
        if self.shop is None:
            raise HTTPException(404, "Точка не найдена.")
        pairs = db.execute(select(Product, Inventory).join(Inventory)
                           .where(Inventory.shop_id == shop_id).order_by(Product.id))
        self.items = {p.id: (p, stock) for p, stock in pairs}
        self.report = dict(sales=0, orders=0, missed=0, refused=0)

    def customer(self):
        name, product_id, quantity = QUEUE[self.shop.customer_index]
        return dict(name=name, product_id=product_id, quantity=quantity)

    def record(self, kind, delta, *, item=None, quantity=0, price=0, source="manual", note=""):
        self.shop.balance += delta
        self.db.add(Transaction(
            shop_id=self.shop.id, day=self.shop.day, kind=kind, source=source,
            product_id=item.product_id if item else None, quantity=quantity,
            unit_price=price, delta=delta, cash_after=self.shop.balance,
            stock_after=item.stock if item else None, note=note,
        ))

    def trade(self, kind, product_id, quantity, source="manual"):
        if product_id not in self.items:
            raise HTTPException(422, "Нет такого товара в этой точке.")
        product, item = self.items[product_id]
        if kind == "purchase":
            cost = product.cost * quantity
            if cost > self.shop.balance:
                conflict(f"Не хватает {cost - self.shop.balance} ₽. Уменьшите партию.")
            note = product.supplier
            if source == "auto":
                note += f" · запас {item.stock} ≤ порога {self.shop.threshold}"
                self.report["orders"] += 1
            item.stock += quantity
            self.record(kind, -cost, item=item, quantity=quantity, price=product.cost,
                        source=source, note=note)
            return
        if kind != "sale" or quantity <= 0:
            raise ValueError("Invalid sale")
        if quantity > item.stock:
            conflict(f"На складе {item.stock} шт., нужно {quantity}.")
        item.stock -= quantity
        item.sold_since_reset += quantity
        self.report["sales"] += 1
        self.record(kind, product.price * quantity, item=item, quantity=quantity,
                    price=product.price, source=source)
        if source == "manual" and QUEUE[self.shop.customer_index][1:] == (product_id, quantity):
            self.shop.customer_index = (self.shop.customer_index + 1) % len(QUEUE)
        self.restock(product_id)

    def restock(self, product_id):
        product, item = self.items[product_id]
        shop = self.shop
        if not shop.auto_order or item.stock > shop.threshold:
            return
        if shop.batch * product.cost > shop.balance:
            self.report["refused"] += 1
            return
        self.trade("purchase", product_id, shop.batch, source="auto")

    def snapshot(self):
        self.db.flush()
        shop = self.shop
        stats = totals(self.db, shop)
        stocks = expected_stock(self.db, shop.id)
        initial = 1000 if shop.id == 1 else 0
        products = [dict(id=p.id, name=p.name, cost=p.cost, price=p.price,
                         supplier=p.supplier, stock=i.stock, weight=i.weight,
                         sold=i.sold_since_reset) for p, i in self.items.values()]
        shops = [dict(id=s.id, name=s.name, cash=s.balance, day=s.day)
                 for s in self.db.scalars(select(Shop).order_by(Shop.id))]
        return dict(
            id=shop.id, name=shop.name, day=shop.day, cash=shop.balance, **stats,
            level=shop.level, stage=LEVELS[shop.level], shops=shops,
            available=max(0, shop.balance - 1000), products=products,
            balanced=shop.balance == initial + stats["change"] and all(
                p["stock"] == stocks.get(p["id"], 0) for p in products),
            customer=self.customer(), operations=recent(self.db, shop.id),
            rule=dict(enabled=shop.auto_order, threshold=shop.threshold, batch=shop.batch),
            report=self.report,
        )
