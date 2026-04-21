#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "Installing dependencies..."
npm install
cd server && npm install && cd ..
cd frontend && npm install && cd ..

echo "Building frontend..."
cd frontend && npm run build && cd ..

echo "Build complete — frontend output at frontend/dist/"
