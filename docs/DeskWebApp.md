# DeskWebApp.md — VocNix Desktop Line-In Booth (`desk-apps/`)

> Context & engineering reference for the **browser-free Desktop Line-In Translator App** living in [`desk-apps/`](../desk-apps/). Referenced by [`AGENTS.md`](../AGENTS.md).
>
> **Spec Kit:** [`specs/013-desktop-linein-app/spec.md`](../specs/013-desktop-linein-app/spec.md)

---

## 1. Purpose

When events run from a PC/Mac connected to a **mixer or USB Line-In audio interface**, capturing audio directly via a native desktop publisher avoids:
- Browser DSP (echo cancellation, AGC, noise suppression) distorting Line-In audio
- Browser tab throttling, sleep, or accidental tab closes
- Browser permission/device-switching surprises

The app captures **48 kHz raw PCM** straight from the OS audio device and publishes real-time **Opus** audio directly into LiveKit — **no changes required on VocNix audience pages**.

---

## 2. Folder Structure

```text
desk-apps/
  README.md                 # End-user quick start & usage guide
  requirements.txt          # livekit>=0.17.0, sounddevice>=0.4.6, numpy>=1.24.0
  core/                     # Shared cross-platform Python engine & UI (macOS + Windows)
    __init__.py
    vocnix_client.py        # Portal/room URL parser, unlock, token minting, 15s heartbeat, Direct HS256 JWT minting
    audio_engine.py         # 48 kHz PortAudio capture, L/R/Mix/Stereo, 0–400% gain + soft limiter, USB auto-resume
    app.py                  # Simple dark-emerald Tkinter UI (stdlib, no Electron/web runtime needed)
  mac/
    run.sh                  # One-command macOS venv setup & launcher
    build_app.sh            # Optional PyInstaller bundler -> desk-apps/mac/dist/VocNix Booth.app
  win/                      # (Planned) Windows launcher & PyInstaller .exe builder reusing core/
```

---

## 3. Connection Modes (`⚙ Settings` in header)

### A. VocNix Server Mode *(Default)*
Accepts **any** of the following in the URL field:
- Common Translator Portal URL: `https://vocnix.site/<event-name>-<eventId>/translate` (also parses `/<event-name>-<eventId>/listen`)
- Direct Translator Room URL: `https://vocnix.site/translator/room/<secureRoomToken>`
- Raw `secureRoomToken`

Flow:
1. For portal links, calls `POST /api/translator/event/<eventId>/unlock` with the event translator password to populate the **Language Channel** dropdown.
2. On **Start Broadcast**, calls `POST /api/livekit/translator-token` → receives `{ token, wsUrl, sessionId, room.useMono }`.
   - Automatically honors any third-party LiveKit server mapped in Super Admin `/admin` (Spec `008` / `011_livekit_configs.sql`).
3. Sends a **15-second heartbeat** (`PATCH /api/sessions/<sessionId>` `{ action: 'resume' }`) while connected and the audio device has not been unplugged for ≥ 5 minutes.
4. On **Stop** (or window close), calls `PATCH /api/sessions/<sessionId>` `{ action: 'stop' }`.

### B. Direct LiveKit Mode *(Standalone — no VocNix backend required)*
Connects straight to **any** third-party LiveKit server (LiveKit Cloud, another self-hosted server, or another app):
- **WebSocket URL:** `wss://...` (or `ws://...`)
- **Auth option 1:** `API Key` + `API Secret` + `Room Name` (mints a standard 4h HS256 LiveKit publisher JWT using Python stdlib `hmac`/`hashlib`/`base64` — zero extra packages)
- **Auth option 2:** Pre-generated publisher JWT token
- **Channel mode:** Mono (speech/low bandwidth) or Stereo
- Skips VocNix API unlock and session heartbeats; reuses the exact same audio & USB auto-resume engine.

---

## 4. Audio Pipeline & USB Auto-Resume (`desk-apps/core/audio_engine.py`)

- **Capture:** `sounddevice.InputStream` at `48000 Hz`, `BLOCK_SIZE = 960` (20 ms frames), `float32`, zero DSP.
- **Channel Routing:**
  - `mix` — L+R average to mono
  - `left` — Ch 1 only to mono
  - `right` — Ch 2 only to mono
  - `stereo` — discrete L/R (or dual-mono when publishing 2ch)
- **Gain + Soft Limiter:** `0%–400%` (`0.0×–4.0×`) followed by `np.tanh(clipped * 1.15) * 0.96` so quiet Line-In sources sound loud and clear without harsh digital clipping.
- **Soundcheck VU Meter:** Live `L`, `R`, and `OUT` RMS bars work **before** broadcasting.
- **Cable / USB Unplug Recovery:**
  - **Analog cable (3.5mm / RCA / XLR):** OS keeps device open; audio resumes instantaneously on replug.
  - **USB audio adapter:** Watchdog checks `stream.active` and callback staleness (`> 1.8s`). While missing, keeps the **LiveKit room connected with silence frames**, re-initializes PortAudio every `1.5s` (`sd._terminate(); sd._initialize()`), matches the adapter **by name** (not index, since USB indices change on replug), and seamlessly resumes publishing live audio into the existing track.
  - **5-minute idle alignment:** If the USB adapter remains unplugged for **≥ 5 minutes**, heartbeats pause so VocNix's server-side 5-minute idle timeout (`specs/010-translator-idle-timeout/`) cleanly marks the room `idle`.

---

## 5. Non-Obvious Engineering Invariants (Important for Edits!)

1. **Tkinter thread-safety on macOS:** **Never** call `root.after(...)` or update Tk widgets from background worker threads. Always push `(event_kind, payload)` tuples into `self._ui_queue` and drain them on the main thread inside `_ui_tick()`.
2. **Python 3 `except` closure rule:** Capture `msg = str(err)` immediately inside `except` blocks before passing to queues/callbacks (Python 3 deletes `err` when exiting the `except` scope).
3. **macOS Aqua button contrast:** `tk.Button` ignores `bg=` on macOS Aqua and draws light/white buttons — always use dark readable foreground text on `sys.platform == "darwin"`.
4. **Keep broadcast controls pinned:** Pack the `Start Broadcast` / `Mute` / `Stop` frame with `side="bottom"` **before** packing the expanding `Activity Log` so controls never clip off-screen on laptop displays.
5. **Never save secrets to disk:** `~/.vocnix_booth.json` stores **only** non-secret preferences (`server_url`, `translator_input`, `translator_name`, `device_name`, `channel_mode`, `gain_pct`, `connection_mode`, `direct_ws_url`, `direct_auth_mode`, `direct_api_key`, `direct_room_name`, `direct_use_mono`). Event passwords, Direct LiveKit API secrets, and JWT tokens stay in memory only.
6. **Keep `desk-apps/core/` OS-agnostic:** Put platform-specific launchers/bundlers strictly under `desk-apps/mac/` and (later) `desk-apps/win/`.

---

## 6. Running & Packaging on macOS

```bash
# Launch (creates desk-apps/mac/.venv and installs deps on first run)
./desk-apps/mac/run.sh

# Optional: build clickable macOS app bundle (desk-apps/mac/dist/VocNix Booth.app)
./desk-apps/mac/build_app.sh

# Headless smoke check (no GUI window)
cd desk-apps && mac/.venv/bin/python3 -m core.app --check
```

- **Permissions:** When macOS asks *"Terminal would like to access the microphone"*, click **Allow** (covers USB/Line-In adapters too).
- **Syntax check:**
  ```bash
  python3 -m py_compile desk-apps/core/__init__.py desk-apps/core/vocnix_client.py desk-apps/core/audio_engine.py desk-apps/core/app.py
  bash -n desk-apps/mac/run.sh desk-apps/mac/build_app.sh
  ```

---

## 7. `.gitignore` Rules

Build, venv, and compiled artifacts are excluded in [`.gitignore`](../.gitignore):
- `.venv/`, `__pycache__/`, `*.py[cod]`, `*$py.class`, `*.so`, `*.dylib`, `*.pyd`, `*.egg-info/`
- `*.spec`, `/dist/`, `desk-apps/**/dist/`, `desk-apps/**/build/`, `desk-apps/**/*.app/`, `desk-apps/**/*.dmg`, `desk-apps/**/*.exe`
- `.vocnix_booth.json`
