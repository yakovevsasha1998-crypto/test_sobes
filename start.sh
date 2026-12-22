#!/usr/bin/env bash
# Быстрая локальная демонстрация. Изолированное сохранение, без PostgreSQL.
set -euo pipefail
cd "$(dirname "$0")"
if [[ -n "${VIRTUAL_ENV:-}" && -x "$VIRTUAL_ENV/bin/python" ]]; then
    py="$VIRTUAL_ENV/bin/python"
else
    if [[ ! -x .venv/bin/python ]]; then
        python3 -m venv .venv
    fi
    py=.venv/bin/python
fi
if ! "$py" -c 'import fastapi, sqlalchemy, alembic, pydantic_settings, uvicorn' 2>/dev/null; then
    "$py" -m pip install -r backend/requirements.txt
fi
export RETAIL_SQLITE="${RETAIL_SQLITE:-$PWD/game.sqlite3}"
"$py" -m alembic upgrade head
echo "Retail Tycoon · http://127.0.0.1:${APP_PORT:-8000}"
exec "$py" -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port "${APP_PORT:-8000}"
