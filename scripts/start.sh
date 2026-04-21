#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ ! -d frontend/dist ]; then
  echo "frontend/dist not found — running build first..."
  bash scripts/build.sh
fi

echo "Starting production server on port ${PORT:-3001}..."
NODE_ENV=production node server/index.js
