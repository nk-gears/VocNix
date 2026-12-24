# Implementation Plan: Translator USB Interface L/R Channel Fallback

**Branch**: `004-usb-lr-channel-fallback` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Files Changed

- `lib/audio/AudioService.ts`
  - Add `MonoInputChannel = 'left' | 'right'`
  - Add `onChannelLevelsChange` & `onInputChannelsDetected` callbacks
  - Set explicit `forceStereo: !useMono`, `dtx: useMono`, `red: useMono` on `publishDefaults` and `publishTrack`
  - Add USB Web Audio API pipeline (`ChannelSplitterNode`, dual RMS `AnalyserNode`s, explicit 1-ch `GainNode` in Mono or `ChannelMergerNode` in Stereo, `sampleRate` matching, `OverconstrainedError` fallback)
  - Add `setMonoChannel(channel)` (live graph re-route) and `switchTranslatorCaptureMode(...)` (live track swap without disconnecting room)
  - Ensure complete hardware release in `cleanupLocalPipeline()` / `cleanup()`
- `app/translator/room/[token]/page.tsx`
  - Add collapsed-by-default **Advanced Audio Settings** section beneath the VU meter
  - Add **No mic signal detected** hint (~4s near-zero signal while live & unmuted in standard Mono mode) with quick link to expand Advanced Audio Settings
  - Add **USB Audio Interface Fallback** toggle, **Left (Ch 1) / Right (Ch 2)** selector, and live dual **L / R** RMS meters
  - Persist `vocnix_mono_channel` in `localStorage` for USB fallback convenience while keeping USB fallback OFF by default

## Constitution Check

- **I. Audio-Only Human Translation**: Compliant.
- **II. Tenant & Room Isolation**: Compliant (translator room auth unchanged).
- **III. Bandwidth-First Real-Time Design**: Compliant (Mono stays default with 24 kbps `AudioPresets.speech`, DTX, RED, `forceStereo: false`; Stereo gets proper `forceStereo: true`, `dtx: false`, `red: false`).
- **IV. Dual Persistence**: N/A (client-side capture pipeline only, no DB change).
- **V. Spec-First & Verified Delivery**: Compliant (`npx tsc --noEmit` + `npm run build`).
