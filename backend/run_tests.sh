#!/usr/bin/env bash
# Run the full test suite — no Docker, no PostgreSQL, no API keys needed.
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Create/activate venv if it doesn't exist
if [ ! -d ".venv" ]; then
  echo "Creating virtual environment..."
  python -m venv .venv
fi

source .venv/bin/activate || source .venv/Scripts/activate  # Windows fallback

echo "Installing dependencies..."
pip install -q -r requirements.txt
pip install -q -r tests/requirements-test.txt

echo ""
echo "Running test suite..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
pytest "$@"
