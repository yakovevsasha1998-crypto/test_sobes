#!/usr/bin/env bash
# Создаём конфигурацию один раз и сохраняем существующие параметры пользователя.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -e backend/.env ]]; then
    umask 077
    password=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')
    printf 'DB_USER=retail\nDB_NAME=retail\nDB_HOST=127.0.0.1\nDB_PORT=5433\nDB_PASSWORD=%s\n' "$password" > backend/.env
fi
docker compose --env-file backend/.env up --build -d --wait
echo "Retail Tycoon · http://127.0.0.1:${APP_PORT:-8000}"
