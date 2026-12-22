"""Действия игрока поверх обычных закупок и продаж."""
from random import Random

from ..models import Inventory, Shop
from .ledger import totals
from .shop import Counter, conflict

GOALS = {1: 500, 2: 2500}
VISITORS = {1: 6, 2: 12, 3: 16}


def configure(counter: Counter, rule):
    shop = counter.shop
    shop.auto_order = rule.enabled
    shop.threshold = rule.threshold
    shop.batch = rule.batch


def reset_learning(counter: Counter):
    for _, item in counter.items.values():
        item.sold_since_reset = 0


def advance(counter: Counter, days: int):
    """Моделируем только выбранную точку. Пропущенный спрос не становится продажей."""
    shop = counter.shop
    ids = list(counter.items)
    for _ in range(days):
        shop.day += 1
        for pid in ids:
            counter.restock(pid)
        # Постоянный seed на день даёт воспроизводимую демонстрацию.
        rng = Random(shop.id * 1_000_000 + shop.day)
        for _ in range(VISITORS[shop.level]):
            weights = [counter.items[pid][1].weight for pid in ids]
            pid = rng.choices(ids, weights=weights)[0]
            quantity = rng.randint(1, 3)
            if counter.items[pid][1].stock < quantity:
                counter.report["missed"] += 1
                continue
            counter.trade("sale", pid, quantity, source="simulation")


def withdraw(counter: Counter, amount: int):
    if amount > counter.shop.balance - 1000:
        conflict("Оставьте в кассе резерв 1 000 ₽. Сначала продайте товар.")
    counter.record("withdrawal", -amount, note="Владелец")


def expand(counter: Counter):
    shop = counter.shop
    if shop.level == 3:
        conflict("Обе точки уже работают.")
    goal = GOALS[shop.level]
    if totals(counter.db, shop)["revenue"] < goal:
        conflict(f"Для роста нужна выручка от {goal} ₽.")
    if shop.level == 1:
        shop.level = 2
        return
    if shop.balance < 2000:
        conflict("Для открытия второй точки нужно 2 000 ₽ в кассе.")
    # Начальный капитал новой точки переводится из первой, деньги не создаются.
    shop.level = 3
    counter.record("transfer_out", -1000, note="Открытие точки «На площади»")
    branch = Shop(name="На площади", level=3, balance=0)
    counter.db.add(branch)
    counter.db.flush()
    for pid in counter.items:
        counter.db.add(Inventory(shop_id=branch.id, product_id=pid))
    Counter(counter.db, branch.id).record("transfer_in", 1000, note="Из точки «У дома»")
