# Feature Specification: Audience Offline Live Transcript (016)

**Status:** Implementing  
**Created:** 2027-01-01  
**Constitution Alignment:** Audio-only human translation (accessibility live captions of the human translator's speech — zero AI translation, zero synthetic voice, zero server compute cost). Off by default to protect bandwidth and battery on mobile devices.

## 1. Goal
Give listeners on `/listen/[eventToken]` an **opt-in "Show Live Transcript"** button that opens a clean popup modal displaying real-time speech-to-text captions generated **100% locally in the browser** from the received LiveKit audio stream using [`dkaraush/tinyasr`](https://github.com/dkaraush/tinyasr) (Apache 2.0, quantized INT4 Zipformer WASM).

## 2. Requirements
1. **Experimental Feature Flag (Env Var, Off by Default):**
   - Gated behind `NEXT_PUBLIC_ENABLE_LIVE_TRANSCRIPT` / `ENABLE_LIVE_TRANSCRIPT` (evaluated on the dynamic Server Component via `lib/config/features.ts`, defaulting to `false`).
   - When disabled, the **Show Live Transcript** button and modal are completely omitted (zero dynamic chunk load, zero WASM/model requests).
2. **Opt-In / Zero Overhead by Default:**
   - Do **not** download WASM, VAD, or language models until the user clicks **Show Live Transcript**.
   - Closing the modal must stop the `AudioContext`, disconnect the stream tap, and terminate the Web Worker to immediately free CPU, battery, and ~120 MB WASM RAM.
2. **Self-Hosted Single-Threaded WASM (Zero COOP/COEP Changes):**
   - Bundle `tinyasr.wasm` (865 KB) and `tinyasr-relaxed.wasm` (861 KB) under `public/vendor/tinyasr/`.
   - Prefer `tinyasr-relaxed.wasm` when `WebAssembly.validate()` passes, else fall back to `tinyasr.wasm`.
   - Do not add `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` headers (avoids breaking third-party logos, OAuth, or LiveKit).
3. **Model Resolution & Caching:**
   - Resolve language model packs from `https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models.json` following the official version rule (`entry.version <= tinyasr_version()`).
   - Auto-select the model matching the listener's locked channel language (`en`, `ml`, `ta`, `hi`, `te`, `kn`, `mr`, `bn`, `gu`, `pa`, `or`, `as`, `ur`, `si`, etc. — e.g. `ta-te-kn-ml.tzf.gz` covers Tamil, Telugu, Kannada, and Malayalam).
   - Cache downloaded model archives in the browser Cache API (`vocnix-tinyasr-v1`) so subsequent opens are instant and work offline.
   - Load `silero_vad.onnx.gz` (~1.9 MB) and optional `tinypar.tpar.gz` (~0.7 MB) alongside the chosen language model with download progress feedback.
4. **LiveKit Remote Audio Tap:**
   - Expose `AudioService.getRemoteAudioMediaStreamTrack()` to tap the live received WebRTC `MediaStreamTrack` without interrupting or muting speaker playback (or interfering with the Web Audio volume boost pipeline).
   - Resample to **16 kHz mono Float32** chunks (40 ms / 640 samples) using an `AudioWorkletProcessor`, with a `ScriptProcessorNode` fallback for older WebViews.
   - Automatically re-attach when the translator track reconnects/resubscribes while the modal is open.
5. **Popup Modal UI:**
   - Clean, readable dark modal with:
     - Language badge & status (`Downloading model…`, `Listening…`, `Waiting for translator audio…`, `Error`)
     - Download progress bar on first use
     - Finalized text + subtly dimmed live partial text
     - Auto-scroll (pauses when user scrolls up)
     - Controls: Font size (`A-` / `A+`), **Copy**, **Clear**, and **Close** (stops engine)
   - Must gracefully explain if the browser lacks `WebAssembly`/`DecompressionStream` or if the channel language isn't supported by `tinyasr`.

## 3. Acceptance Criteria
- Before clicking **Show Live Transcript**, zero `tinyasr` network requests occur and zero worker/audio resources are created.
- Clicking **Show Live Transcript** downloads the single-threaded WASM + VAD + matching language model, displays live captions from the LiveKit audio track, and caches the model for instant reuse.
- Closing the modal terminates the Web Worker and closes the transcription `AudioContext` cleanly.
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
