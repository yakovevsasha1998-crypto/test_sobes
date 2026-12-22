FROM python:3.14-slim
WORKDIR /game
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY backend/requirements.txt /tmp/requirements.txt
RUN python -m pip install --no-cache-dir -r /tmp/requirements.txt && useradd --create-home game
COPY alembic.ini .
COPY migrations migrations
COPY backend/app backend/app
COPY frontend frontend
USER game
EXPOSE 8000
CMD ["sh", "-c", "python -m alembic upgrade head && exec python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000"]
