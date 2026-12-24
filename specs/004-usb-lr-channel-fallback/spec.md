# Feature Specification: Translator USB Interface L/R Channel Fallback

**Feature Branch**: `004-usb-lr-channel-fallback`

**Created**: 2026-12-24

**Status**: Approved for Implementation

**Input**: User description: "optional L/R input picker for USB interfaces can be shown under advanced settings for the translator. It should be a fallback in case the translator page unable to capture any signals using mono"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Keep Default Mono Capture Simple (Priority: P1)

As an everyday translator using a laptop, headset, or phone microphone, the broadcast page should keep using standard Mono capture with browser noise suppression/echo cancellation by default, with Advanced Audio Settings collapsed so the UI stays simple.

**Why this priority**: Most translators use standard microphones and should not see mixer controls unless needed.

**Independent Test**: Open `/translator/room/[token]`; verify **Advanced Audio Settings** is collapsed by default and standard Mono capture is used unless toggled on.

**Acceptance Scenarios**:

1. **Given** a translator opens the booth, **When** the page loads, **Then** standard mic capture is active by default and Advanced Audio Settings is collapsed.
2. **Given** standard Mono is live and speech is captured normally, **When** the translator broadcasts, **Then** browser echo cancellation, noise suppression, and auto-gain remain enabled with `AudioPresets.speech` (24 kbps), `dtx: true`, `red: true`, and `forceStereo: false`.

---

### User Story 2 - No-Signal Hint & USB L/R Channel Fallback (Priority: P1)

As a translator using a USB audio interface or soundboard mixer, if standard Mono capture receives no signal (near-zero input level while live and unmuted), the console should gently prompt me to open **Advanced Audio Settings**, where I can enable **USB Audio Interface Fallback** and choose the **Left (L)** or **Right (R)** input channel with live dual L/R meters.

**Why this priority**: Solves silent broadcasts when a single mic is plugged into only channel 1 (L) or channel 2 (R) of a stereo USB interface.

**Independent Test**: Start a live Mono broadcast; wait ~4 seconds with zero input signal and verify the non-intrusive fallback hint appears. Expand Advanced Audio Settings, enable USB Interface Fallback, switch between Left and Right channels, and verify dual L/R RMS meters and live re-routing work without disconnecting the room.

**Acceptance Scenarios**:

1. **Given** a translator is live and unmuted in standard Mono mode with no detected input signal for ~4 seconds, **Then** a subtle tip appears linking directly to **Advanced Audio Settings**.
2. **Given** the translator enables **USB Audio Interface Fallback** (before or during a live broadcast), **Then** capture switches to raw 2-channel input (browser DSP disabled to prevent collapsing L/R) routed through a channel splitter so only the selected **Left** or **Right** channel feeds the Mono output.
3. **Given** USB Interface Fallback is active during a live broadcast, **When** the translator switches between **Left** and **Right**, **Then** audio routing updates instantaneously without disconnecting from the room.
4. **Given** Stereo event mode (`useMono: false`), **Then** publishing uses `AudioPresets.musicStereo`, `forceStereo: true`, `dtx: false`, and `red: false`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Translator room MUST keep standard Mono/Stereo capture with browser DSP enabled as the default.
- **FR-002**: Translator room MUST provide a collapsible **Advanced Audio Settings** panel (collapsed by default) containing a **USB Audio Interface Mode (L/R Fallback)** toggle, **Left / Right** input channel selector, and dual **L / R** signal meters.
- **FR-003**: While broadcasting live & unmuted in standard Mono mode, if no signal is captured for ~4 seconds, UI MUST display a dismissible/clickable hint pointing to Advanced Audio Settings.
- **FR-004**: When USB Interface Fallback is enabled, capture MUST disable browser DSP (`echoCancellation`, `noiseSuppression`, `autoGainControl` = `false`), request stereo (`channelCount: { ideal: 2 }`), handle `OverconstrainedError` with relaxed constraints, match `AudioContext` `sampleRate`, and release hardware resources cleanly on error/disconnect.
- **FR-005**: In Mono mode with USB Fallback, only the chosen channel (`0` = Left, `1` = Right if available) MUST be routed into an explicit 1-channel `GainNode` → 1-channel `MediaStreamDestination`. Switching Left/Right MUST re-route live without reconnecting.
- **FR-006**: LiveKit publishing MUST explicitly set `forceStereo: !useMono`, `dtx: useMono`, and `red: useMono` (`AudioPresets.speech` for Mono, `AudioPresets.musicStereo` for Stereo).
- **FR-007**: Toggling USB Interface Fallback while already broadcasting MUST hot-swap the published microphone track without dropping the LiveKit room connection or active session.

## Success Criteria *(mandatory)*

- **SC-001**: Default UI adds zero clutter for standard microphone users (Advanced Audio Settings collapsed by default).
- **SC-002**: Translators using a single-channel USB mixer input can detect which channel (L/R) has signal via dual meters and route it instantaneously without leaving the room.
- **SC-003**: `npx tsc --noEmit` and `npm run build` succeed cleanly with zero errors.
