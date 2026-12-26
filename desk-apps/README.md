# VocNix Desktop Line-In Booth (`desk-apps/`)

Lightweight, **browser-free** desktop publisher that captures audio directly from a **Line-In / USB audio interface** (zero browser echo cancellation/AGC) and publishes straight to VocNix LiveKit (`wss://lk.vocnix.site`).

## Folder Layout
```text
desk-apps/
  requirements.txt       # Shared Python dependencies (livekit, sounddevice, numpy)
  core/                  # Shared cross-platform engine & UI (macOS + Windows)
    vocnix_client.py     # Portal unlock, token minting, 15s heartbeat, session stop
    audio_engine.py      # 48 kHz capture, L/R/Mix/Stereo, gain + soft limiter, USB auto-resume
    app.py               # Simple Tkinter desktop UI
  mac/
    run.sh               # One-command macOS setup & launcher
    build_app.sh         # Optional: bundle as "VocNix Booth.app"
  win/                   # (Planned) Windows launcher & PyInstaller .exe builder
```

## Quick Start on macOS
```bash
chmod +x desk-apps/mac/run.sh desk-apps/mac/build_app.sh
./desk-apps/mac/run.sh
```
On first run, `run.sh` creates `desk-apps/mac/.venv`, installs `livekit`, `sounddevice`, and `numpy`, and opens **VocNix Booth**.

> **macOS permission:** When macOS asks *"Terminal would like to access the microphone"*, click **Allow** (macOS treats USB/Line-In adapters under Microphone permission).

## How to Test
1. **Paste your link** in *Translator Portal URL / Room URL / Token*:
   - Common Translator Portal URL: `https://vocnix.site/<event-name>-<eventId>/translate`
   - Or a direct Room URL: `https://vocnix.site/translator/room/<token>`
   - Or a raw room token.
2. **Enter the event translator password** (never saved to disk).
3. Click **Load Event Languages** and pick your language (for portal links).
4. Pick your **Line-In / USB audio interface**, choose **L+R Mix**, **Left (Ch 1)**, **Right (Ch 2)**, or **Stereo**, and adjust **Input Gain Boost (0%–400%)**.
5. Click **Start Soundcheck Meter** to verify L/R/OUT signal levels before going live.
6. Click **Start Broadcast** — audio streams directly over WebRTC Opus to LiveKit with a 15s session heartbeat.

## USB / Cable Unplug Recovery
- **Analog 3.5mm / RCA / XLR cable** unplugged & replugged: resumes instantaneously with no disconnect.
- **USB audio adapter** unplugged & replugged: the watchdog feeds silence frames to keep LiveKit connected, refreshes PortAudio every 1.5s, matches your adapter **by name**, and resumes audio automatically when plugged back in.
- If the USB adapter stays unplugged for **≥ 5 minutes**, heartbeats pause so VocNix's server-side 5-minute idle timeout cleanly marks the room `idle`.

## Security
- Non-secret UI preferences are stored in `~/.vocnix_booth.json`.
- Event translator passwords are **never** written to disk.

## Optional: Bundle as a macOS `.app`
```bash
./desk-apps/mac/build_app.sh
```
Produces `desk-apps/mac/dist/VocNix Booth.app`.
