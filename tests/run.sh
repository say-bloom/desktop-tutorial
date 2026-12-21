#!/usr/bin/env bash
# Serves the repository on http://127.0.0.1:8123 and runs the checks against beta/ (or the path given).
set -e
cd "$(dirname "$0")/.."
python3 -m http.server 8123 --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER' EXIT
sleep 1
node tests/check.cjs "http://127.0.0.1:8123/${1:-beta/}"
