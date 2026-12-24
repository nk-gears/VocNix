# Feature Specification: Mobile Wake Lock & Background Audio Keep-Alive

**Feature Branch**: `005-mobile-wake-lock`

**Created**: 2026-12-24

**Status**: Approved for Implementation

**Input**: User description: "Also, can you please ensure if any of the user access the app from Mobile, you keep the session active even if the display screen timeout due to idle. I mean using wakelock feature. Not sure whether its already handled"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Keep Audience Listener Session Awake on Mobile (Priority: P1)

As an audience listener joining an event on my phone, I want the screen to stay awake while listening so my session doesn't get interrupted by idle screen timeout — and if I lock the screen or switch apps temporarily, playback and session heartbeats should resume cleanly when I return.

**Why this priority**: Audience members listen passively for long periods without touching their phone.

**Independent Test**: Connect to `/listen/[eventToken]` on a Wake Lock-capable browser; verify a screen wake lock is requested, a subtle **Screen Awake** indicator appears, the lock is re-acquired after switching tabs back to visible, and released on Exit.

### User Story 2 - Keep Translator Booth Awake on Mobile (Priority: P1)

As a human translator broadcasting or paused from a mobile device or tablet, I want the screen wake lock held while my session is active so the browser never suspends my microphone due to idle screen timeout.

**Why this priority**: Translators must not silently drop mid-broadcast due to idle timeout.

**Independent Test**: Start a broadcast on `/translator/room/[token]`; verify the screen wake lock is requested while live/paused, re-acquired on `visibilitychange`, and released when stopped or leaving the page.

## Requirements *(mandatory)*

- **FR-001**: System MUST request the browser Screen Wake Lock (`navigator.wakeLock.request('screen')`) automatically whenever a Translator session is `live`/`paused` or an Audience listener is connected (`audioConnected`).
- **FR-002**: System MUST automatically re-acquire the wake lock whenever the page returns to `document.visibilityState === 'visible'` while the session remains active.
- **FR-003**: System MUST release the wake lock immediately when the user stops broadcasting, exits the audience session, or unmounts the page.
- **FR-004**: System MUST degrade gracefully (no errors or broken audio) on browsers/environments where Screen Wake Lock is unsupported or denied.
- **FR-005**: System MUST populate the **Media Session API** metadata (event title, language, organization) during active audio sessions so mobile OSes better preserve background audio playback if the user manually locks the screen.
- **FR-006**: On the Audience portal, returning to the visible tab while connected MUST attempt to resume `<audio>` playback if paused by the mobile OS and immediately refresh room stats/heartbeat.
- **FR-007**: Both live portals MUST display a subtle **Screen Awake** badge when the wake lock is actively held.

## Success Criteria *(mandatory)*

- **SC-001**: Zero uncaught errors on browsers without `navigator.wakeLock` or `navigator.mediaSession`.
- **SC-002**: Wake lock is cleanly acquired while active, re-acquired on tab visibility return, and released on stop/exit.
- **SC-003**: `npx tsc --noEmit` passes with zero errors.
