"""Integration tests with real FastAPI routing and an isolated on-disk database."""
import asyncio
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from alembic import command
from alembic.config import Config
from sqlalchemy import event

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
storage = tempfile.TemporaryDirectory()
database = Path(storage.name) / "game.sqlite3"
os.environ["RETAIL_SQLITE"] = str(database)

from app.main import app
from app.database import engine


def setUpModule():
    command.upgrade(Config(str(ROOT / "alembic.ini")), "head")
    engine.dispose()
    shutil.copyfile(database, database.with_suffix(".seed"))


def tearDownModule():
    engine.dispose()
    storage.cleanup()


async def request(path, body=None):
    """Send an ASGI request in process. No network, server or credentials required."""
    url = urlsplit(path)
    raw = b"" if body is None else json.dumps(body).encode()
    scope = dict(type="http", asgi={"version":"3.0", "spec_version":"2.4"}, http_version="1.1",
                 method="GET" if body is None else "POST", scheme="http",
                 path=url.path, raw_path=url.path.encode(), query_string=url.query.encode(),
                 headers=[(b"content-type", b"application/json")], root_path="")
    messages = []

    delivered = False
    async def receive():
        nonlocal delivered
        if delivered:
            await asyncio.Event().wait()
        delivered = True
        return {"type": "http.request", "body": raw, "more_body": False}

    async def send(message):
        messages.append(message)

    await app(scope, receive, send)
    data = b"".join(m.get("body", b"") for m in messages)
    status = messages[0]["status"]
    if path.startswith(("/api/", "/health")):
        return status, json.loads(data)
    return status, data


class Game(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        engine.dispose()
        shutil.copyfile(database.with_suffix(".seed"), database)

    async def ask(self, path="", expect=200, shop=1, **fields):
        status, data = await request(f"/api/shops/{shop}"+path, fields or None)
        self.assertEqual(status, expect, data)
        return data

    async def act(self, action, expect=200, shop=1):
        status, data = await request(f"/api/shops/{shop}/"+action, {})
        self.assertEqual(status, expect, data)
        return data

    async def test_health_and_ui(self):
        self.assertEqual(await request("/health"), (200, {"status": "ok"}))
        self.assertEqual((await request("/"))[0], 307)
        for file in ("index.html", "manage.js", "api.js", "network.svg", "app.js"):
            self.assertEqual((await request("/game/"+file))[0], 200)

    async def test_trade_and_reopen(self):
        a = await self.ask("/purchases", product_id=1, quantity=10)
        self.assertEqual(a["cash"], 700)
        b = await self.ask("/sales", product_id=1, quantity=2)
        self.assertEqual((b["cash"], b["revenue"], b["expenses"]), (800, 100, 300))
        self.assertEqual(b["products"][0]["stock"], 8)
        self.assertEqual(b["customer"]["name"], "Павел")
        self.assertEqual([x["delta"] for x in b["operations"]], [100, -300])
        await self.ask("/sales", 409, product_id=1, quantity=9)
        await self.ask("/purchases", 409, product_id=1, quantity=27)
        engine.dispose()
        b["report"]["sales"] = 0
        self.assertEqual(b, await self.ask())

    async def test_invalid_inputs(self):
        for value in (0, -1, True, 2.5, "5", None, 10**12):
            await self.ask("/purchases", 422, product_id=1, quantity=value)
        await self.ask("/sales", 422, product_id=1, quantity=1, price=0)
        await self.ask("/purchases", 422, product_id=80, quantity=2)
        await self.ask("/simulate", 422, days=101)
        await self.ask("/ledger?start=2&end=1", 422)
        await self.ask(expect=404, shop=19)
        self.assertEqual((await self.ask())["operations"], [])

    async def test_last_unit_has_one_buyer(self):
        await self.ask("/purchases", product_id=1, quantity=1)
        results = await asyncio.gather(*[
            request("/api/shops/1/sales", dict(product_id=1, quantity=1)) for _ in range(2)
        ])
        self.assertEqual(sorted(r[0] for r in results), [200, 409])
        state = await self.ask()
        self.assertEqual((state["cash"], state["products"][0]["stock"]), (1020, 0))

    async def test_exact_balance_and_skipped_orders(self):
        await self.ask("/purchases", product_id=2, quantity=25)
        await self.ask("/rule", enabled=True, batch=100, threshold=100)
        s = await self.ask("/simulate", days=1)
        self.assertGreaterEqual(s["report"]["refused"], 4)
        self.assertEqual(s["expenses"], 1000)
        self.assertTrue(s["balanced"])

    async def test_withdrawal_and_learning(self):
        await self.ask("/withdrawals", 409, amount=1)
        await self.ask("/purchases", product_id=1, quantity=10)
        sale = await self.ask("/sales", product_id=1, quantity=10)
        self.assertEqual(sale["products"][0]["weight"], 5)
        s = await self.ask("/withdrawals", amount=200)
        self.assertEqual((s["cash"], s["withdrawn"], s["expenses"]), (1000, 200, 300))
        await self.ask("/withdrawals", 409, amount=1)
        reset = await self.act("learning/reset")
        self.assertEqual([p["weight"] for p in reset["products"]], [1]*4)
        self.assertEqual(s["operations"], reset["operations"])

    async def test_expansion_and_periods(self):
        await self.act("expand", 409)
        await self.ask("/rule", enabled=True, batch=5, threshold=2)
        await self.ask("/simulate", days=3)
        store = await self.act("expand")
        self.assertEqual(store["level"], 2)
        before = await self.ask("/simulate", days=7)
        after = await self.act("expand")
        self.assertEqual(after["cash"] + 1000, before["cash"])
        self.assertTrue(after["balanced"])
        branch = await self.ask(shop=2)
        self.assertEqual((branch["cash"], branch["transfers"]), (1000, 1000))
        self.assertTrue(branch["balanced"])
        self.assertEqual(branch["revenue"], 0)
        await self.act("expand", 409)
        await self.ask("/purchases", shop=2, quantity=1, product_id=1)
        self.assertEqual((await self.ask())["cash"], after["cash"])
        a = await self.ask("/ledger?end=4")
        b = await self.ask("/ledger?start=5")
        self.assertEqual(a["closing"], b["opening"])
        self.assertEqual(a["change"] + b["change"], after["cash"] - 1000)
        self.assertTrue(a["balanced"] and b["balanced"])

    async def test_load_and_pagination(self):
        await self.ask("/rule", enabled=True, batch=5, threshold=2)
        await self.ask("/simulate", days=5)
        await self.act("expand")
        s = await self.ask("/simulate", days=100)
        self.assertTrue(s["balanced"])
        first = await self.ask("/ledger")
        self.assertGreater(first["count"], 1000)
        self.assertEqual(len(first["operations"]), 6)
        second = await self.ask("/ledger?page=2")
        self.assertGreater(first["operations"][-1]["id"], second["operations"][0]["id"])
        filtered = await self.ask("/ledger?source=auto&q=%D0%92%D0%9E%D0%94")
        self.assertTrue(filtered["operations"])
        self.assertTrue(all(x["product_id"] == 1 and x["source"] == "auto"
                            for x in filtered["operations"]))
        self.assertEqual(filtered["change"], first["change"])

    async def test_failed_ledger_write_rolls_back_money_and_stock(self):
        def reject(conn, cursor, statement, params, ctx, many):
            if statement.startswith("INSERT INTO transactions"):
                raise RuntimeError("test rollback")
        before = await self.ask()
        event.listen(engine, "before_cursor_execute", reject)
        try:
            with self.assertRaisesRegex(RuntimeError, "test rollback"):
                await self.ask("/purchases", product_id=1, quantity=2)
        finally:
            event.remove(engine, "before_cursor_execute", reject)
        self.assertEqual(before, await self.ask())


if __name__ == "__main__":
    unittest.main()
