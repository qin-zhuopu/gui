#!/usr/bin/env bash
# 检查 .env 中是否存在 VITE_DEV_SERVER_PORT
set -euo pipefail

ENV_FILE="../.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: $ENV_FILE not found"
  exit 1
fi

PORT=$(grep -E '^VITE_DEV_SERVER_PORT=' "$ENV_FILE" | cut -d'=' -f2)

if [ -z "$PORT" ]; then
  echo "ERROR: VITE_DEV_SERVER_PORT not defined in $ENV_FILE"
  exit 1
fi

echo "OK: VITE_DEV_SERVER_PORT=$PORT"
