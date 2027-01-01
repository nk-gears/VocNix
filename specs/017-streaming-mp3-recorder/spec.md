# Feature Specification: Streaming MP3 Recorder & Crash Recovery (017)

**Status:** Implementing  
**Created:** 2027-01-01  
**Constitution Alignment:** Client-side audio recording of the real human translator's microphone (zero server upload cost, zero AI features, graceful fallback if IndexedDB is unavailable).

## 1. Problem Statement
The previous `Mp3Recorder` buffered all raw `MediaRecorder` chunks in RAM and ran `decodeAudioData()` over the entire recording on Stop. On 1–3+ hour sessions, uncompressed Float32 + Int16 copies could reach **2–4 GB RAM**, freeze the UI, or crash the tab—and any tab refresh/crash lost the entire recording.

## 2. Requirements
1. **Real-Time Streaming MP3 Encoding (Flat RAM, Instant Stop):**
   - Capture mono PCM directly via `AudioWorklet` (with `ScriptProcessorNode` fallback for older WebViews) and encode incrementally with `@breezystack/lamejs` (`64 kbps` mono speech by default — ~28 MB/hr, crystal-clear voice).
   - Eliminate `decodeAudioData()` and full-session RAM buffers completely so RAM stays flat (~15–30 MB) regardless of recording duration and **Stop** finishes almost instantly.
   - Use `deviceId: { ideal }` (instead of `exact`) so capture stays resilient when audio devices change.
2. **Crash-Safe IndexedDB Persistence (`vocnix_mp3_recordings_v1`):**
   - Flush encoded MP3 byte chunks to IndexedDB roughly every **5 seconds** (plus immediately on pause/stop) to minimize flash writes and battery usage.
   - Store lightweight session metadata (`id`, `languageName`, `eventTitle`, `durationSeconds`, `totalBytes`, `updatedAt`, `status`).
   - Gracefully fall back to an in-memory chunk array if IndexedDB is unavailable (e.g., restricted private browsing).
   - Keep `beforeunload` protection while recording/paused.
3. **Recovery UI on Reload:**
   - Expose `Mp3Recorder.listRecoverableSessions()`, `Mp3Recorder.recoverSession(id)`, and `Mp3Recorder.discardSession(id)`.
   - On the Translator Booth page, display a compact recovery banner if a saved recording is found in IndexedDB with **Download MP3** and **Discard** actions.
   - Discard the saved IndexedDB session cleanly when the user clicks **New Recording** or **Discard**.

## 3. Acceptance Criteria
- Recording for any duration never invokes `decodeAudioData()` and keeps JS heap flat.
- Closing/reloading mid-recording preserves previously flushed MP3 chunks in IndexedDB and surfaces the recovery banner on return.
- Stopping a recording returns a valid playable/downloadable `.mp3` almost instantaneously.
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
