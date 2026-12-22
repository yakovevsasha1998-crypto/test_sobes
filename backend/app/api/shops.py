from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query

from ..database import atomic
from ..schemas import Kind, Rule, Simulation, Trade, Withdrawal
from ..services import game
from ..services.ledger import history
from ..services.shop import Counter

router = APIRouter(prefix="/api/shops/{shop_id}", tags=["Торговая точка"])
ShopId = Annotated[int, Path(gt=0, le=2_147_483_647)]


async def play(shop_id, action=None):
    def work(db):
        counter = Counter(db, shop_id)
        if action:
            action(counter)
        result = counter.snapshot()
        result["goal"] = game.GOALS.get(counter.shop.level)
        result["visitors"] = game.VISITORS[counter.shop.level]
        return result

    return await atomic(work)


@router.get("")
async def state(shop_id: ShopId):
    return await play(shop_id)


@router.post("/purchases")
async def purchase(shop_id: ShopId, body: Trade):
    return await play(shop_id, lambda c: c.trade("purchase", body.product_id, body.quantity))


@router.post("/sales")
async def sale(shop_id: ShopId, body: Trade):
    return await play(shop_id, lambda c: c.trade("sale", body.product_id, body.quantity))


@router.post("/withdrawals")
async def withdrawal(shop_id: ShopId, body: Withdrawal):
    return await play(shop_id, lambda c: game.withdraw(c, body.amount))


@router.post("/rule")
async def configure(shop_id: ShopId, body: Rule):
    return await play(shop_id, lambda c: game.configure(c, body))


@router.post("/simulate")
async def simulate(shop_id: ShopId, body: Simulation):
    return await play(shop_id, lambda c: game.advance(c, body.days))


@router.post("/learning/reset")
async def reset_learning(shop_id: ShopId):
    return await play(shop_id, game.reset_learning)


@router.post("/expand")
async def expand(shop_id: ShopId):
    return await play(shop_id, game.expand)


@router.get("/ledger")
async def ledger(
    shop_id: ShopId, start: int = Query(1, gt=0, le=2_147_483_647),
    end: int | None = Query(None, gt=0, le=2_147_483_647),
    page: int = Query(1, gt=0), kind: Kind | None = None,
    q: str = Query("", max_length=100),
    source: Literal["manual", "simulation", "auto"] | None = None,
):
    def read(db):
        current = Counter(db, shop_id).shop
        if not start <= (end or current.day) <= current.day:
            raise HTTPException(422, "Проверьте диапазон игровых дней.")
        return history(db, current, start, end, page, kind, q.strip(), source)

    return await atomic(read)
