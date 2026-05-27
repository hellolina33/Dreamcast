#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# Install deps if needed
pip3 install -r requirements.txt -q --ignore-installed 2>/dev/null || true

mkdir -p downloads

echo ""
echo "  📸 Instagram Scraper"
echo "  ─────────────────────"
echo "  Open: http://localhost:5001"
echo ""

python3 app.py
