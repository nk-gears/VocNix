#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DESK_APPS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
VENV_DIR="$SCRIPT_DIR/.venv"

echo "=== VocNix Booth (macOS Line-In Desktop App) ==="

if ! command -v python3 >/dev/null 2>&1; then
  echo "Error: python3 is not installed."
  exit 1
fi

if [ ! -d "$VENV_DIR" ]; then
  echo "Creating Python virtual environment at $VENV_DIR..."
  python3 -m venv "$VENV_DIR"
fi

# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"

python3 -m pip install --upgrade pip >/dev/null 2>&1 || true

if ! python3 -c "import livekit, sounddevice, numpy" >/dev/null 2>&1; then
  echo "Installing audio & LiveKit dependencies..."
  python3 -m pip install -r "$DESK_APPS_DIR/requirements.txt"
fi

echo "Launching VocNix Booth..."
echo "Tip: macOS may ask for Microphone access for Terminal — click Allow so Line-In audio can be captured."
cd "$DESK_APPS_DIR"
exec python3 -m core.app "$@"
