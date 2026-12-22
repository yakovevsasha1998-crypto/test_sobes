from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .api.shops import router
from .database import atomic

app = FastAPI(title="Retail Tycoon API", version="1.0.0")
app.include_router(router)


@app.get("/health", name="Мониторинг приложения")
async def health():
    await atomic(lambda db: db.execute(text("SELECT id FROM shops WHERE id = 1")).scalar_one())
    return {"status": "ok"}


@app.get("/", include_in_schema=False)
async def home():
    return RedirectResponse("/game/?mode=api")


web = Path(__file__).resolve().parents[2] / "frontend"
app.mount("/game", StaticFiles(directory=web, html=True), name="game")
