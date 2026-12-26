#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DESK_APPS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
VENV_DIR="$SCRIPT_DIR/.venv"

if [ ! -d "$VENV_DIR" ]; then
  echo "Run ./desk-apps/mac/run.sh first to create the virtual environment."
  exit 1
fi

# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"

python3 -m pip install pyinstaller
cd "$DESK_APPS_DIR"

pyinstaller \
  --windowed \
  --name "VocNix Booth" \
  --distpath "$SCRIPT_DIR/dist" \
  --workpath "$SCRIPT_DIR/build" \
  --specpath "$SCRIPT_DIR/build" \
  --collect-all livekit \
  --collect-all sounddevice \
  core/app.py

echo "Built: $SCRIPT_DIR/dist/VocNix Booth.app"
