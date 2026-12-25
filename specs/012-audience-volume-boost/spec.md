# Feature Specification: Audience Audio Volume Boost (012)

**Status:** Implementing  
**Created:** 2026-12-25  
**Constitution Alignment:** Audio-only human translation, safe client-side processing, full mobile/iOS Safari background audio compatibility.

## 1. Problem Statement
Standard HTML `<audio>.volume` is strictly capped at `1.0` (100%). When a translator's microphone or USB audio interface produces quiet input levels, audience members cannot raise playback volume high enough even when both their device volume and the page slider are at maximum.

## 2. Solution
Extend the audience volume control from **0% to 300%** (`0.0`–`3.0`) using a Web Audio API boost pipeline with a soft limiter:
- **0% – 100% (`gain <= 1.0`):** Uses native `<audio>.volume` directly (zero Web Audio overhead, guaranteed iOS Safari background/locked-screen playback).
- **101% – 300% (`gain > 1.0`):** Routes `remoteTrack.mediaStreamTrack` through:
  `MediaStreamAudioSourceNode → GainNode (gain = 1.0–3.0) → DynamicsCompressorNode (soft limiter) → AudioContext.destination`
  - Smooth gain ramping via `setTargetAtTime` prevents clicks/pops.
  - Raw `<audio>` element is muted **only while `AudioContext.state === 'running'`** — if a mobile OS suspends the context, playback automatically falls back to unmuted `<audio>.volume = 1.0` so audio never drops silently.
- **UI Controls (`AudienceListenClient.tsx`):**
  - Range slider `0` → `3` (`step 0.1`) with live percentage readout and `BOOST` indicator above 100%.
  - One-tap preset pills: **`100%` · `150%` · `200%` · `300%`**.
  - Persists preferred level in `localStorage` (`vocnix_audience_volume`).
  - Re-resumes `AudioContext` on `visibilitychange` when returning to foreground.

## 3. Acceptance Criteria
- Volume slider and preset pills boost live speech clearly up to 300% without harsh clipping.
- No double audio / echo when boost is enabled.
- Mute toggle silences both native `<audio>` and Web Audio boost pipeline.
- Clean teardown of `AudioContext` and nodes on disconnect / track unsubscribe.
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
