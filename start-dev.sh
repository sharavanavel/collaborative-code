#!/usr/bin/env bash
set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -d "$DIR/backend/node_modules" ]; then
  echo "Installing backend dependencies..."
  npm install --prefix "$DIR/backend"
fi

if [ ! -d "$DIR/frontend/node_modules" ]; then
  echo "Installing frontend dependencies..."
  npm install --prefix "$DIR/frontend"
fi

echo "Starting CollaborativeCode..."
echo "Backend:  http://localhost:5000"
echo "Frontend: http://localhost:5173"
node "$DIR/scripts/start-all.js"
