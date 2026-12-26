# Feature Specification: Desktop Line-In Translator App (013)

**Status:** Implementing  
**Created:** 2026-12-26  
**Location:** `desk-apps/` (shared `core/`, macOS launcher in `mac/`, Windows launcher to be added in `win/`).  
**Constitution Alignment:** Audio-only human translation, no hardcoded secrets, never persists translator password to disk, compatible with existing VocNix auth, token, and 5-minute idle timeout APIs.

## 1. Purpose
Provide a lightweight, browser-free desktop app for capturing audio directly from a PC/Mac Line-In or USB audio interface and publishing real-time Opus audio straight to VocNix LiveKit rooms.

## 2. Requirements
1. **Shared Cross-Platform Core (`desk-apps/core/`):**
   - `vocnix_client.py`: supports Common Translator Portal URL (`/<slug>-<uuid>/translate`), Direct Translator Room URL (`/translator/room/<token>`), or raw `secureRoomToken`. Handles event unlock, token minting, 15s heartbeat, and clean session stop.
   - `audio_engine.py`: captures 48 kHz audio directly via `sounddevice` (no browser DSP), supports `mix` / `left` / `right` / `stereo`, input gain boost (`0%–400%`) with soft `tanh` limiter, live L/R + RMS level metering (works even before going live for soundcheck), and LiveKit WebRTC Opus publishing via official `livekit` Python SDK.
   - `app.py`: simple, clean Tkinter UI (works natively on macOS now and Windows later).
2. **USB Unplug / Replug Auto-Resume:**
   - Analog cable unplug/replug resumes instantaneously without disconnect.
   - USB adapter unplug/replug is detected by the watchdog loop, feeds silence frames to keep LiveKit alive, refreshes PortAudio device list, matches the adapter **by name** every 1.5s, and seamlessly resumes audio into the existing LiveKit track.
   - If the adapter stays unplugged ≥ 5 minutes, session heartbeats pause so VocNix's server-side 5-minute idle timeout cleanly sets the room to `idle`.
3. **Security:**
   - Saves only non-secret UI preferences (`server_url`, `device_name`, `channel`, `gain`, `translator_name`) in `~/.vocnix_booth.json`. Never stores `translator_password` on disk.
4. **macOS First (`desk-apps/mac/`):**
   - `run.sh` creates `.venv`, installs dependencies, and launches the app.
   - `build_app.sh` optionally bundles `VocNix Booth.app` via PyInstaller.
