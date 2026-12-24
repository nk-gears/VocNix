# Feature Specification: Per-Event Mono / Stereo Audio Configuration

**Feature Branch**: `002-event-mono-stereo`

**Created**: 2026-12-24

**Status**: Verified & Complete (Audited against existing implementation)

**Input**: User description: "Add support to configure any new event mono or stereo. By default it should be mono. This way when users/audiences use the application, it will consume less data/network"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create Event with Default Mono Audio (Priority: P1)

As an Organization Admin, when I create a new event, the audio channel mode should default to **Mono** so translators and audiences automatically consume ~50–70% less network bandwidth without extra configuration.

**Why this priority**: Saves bandwidth and improves reliability on constrained mobile networks by default.

**Independent Test**: Open the Create Event modal, verify **Mono (Default · Bandwidth Saver)** is pre-selected, create the event, and confirm both `use_mono: true` and `useMono: true` are persisted and propagated to translator and audience endpoints.

**Acceptance Scenarios**:

1. **Given** an admin creates a new event without touching audio settings, **When** the event is saved, **Then** its audio mode defaults to **Mono**.
2. **Given** an event is configured as Mono, **When** a translator broadcasts or a listener joins, **Then** both endpoints receive `useMono: true` and display the Mono Data Saver badge.

---

### User Story 2 - Configure or Toggle Stereo Mode Per Event (Priority: P1)

As an Organization Admin, I can toggle an event to **Stereo** during event creation or later while editing the event when higher-fidelity stereo audio is required.

**Why this priority**: Gives organizers flexibility for music/high-fidelity events without giving up the mono default.

**Independent Test**: Create an event with Mono toggled off (Stereo), confirm `use_mono: false` / `useMono: false` persists, then edit the event back to Mono and verify persistence.

**Acceptance Scenarios**:

1. **Given** an admin toggles Mono off during event creation, **When** saved, **Then** the event stores `use_mono: false` / `useMono: false` and displays **Stereo**.
2. **Given** an existing Stereo event, **When** an admin edits it and toggles Mono on, **Then** the event switches to Mono across APIs and portals.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST default every new event to Mono (`use_mono: true` / `useMono: true`).
- **FR-002**: Event creation and edit forms MUST provide a toggle between Mono (default) and Stereo.
- **FR-003**: API endpoints (`POST /api/events`, `PATCH /api/events/[id]`, `POST /api/livekit/translator-token`, `POST /api/livekit/audience-token`, `GET /api/audience/event/[eventToken]`) MUST expose and honor the event's audio mode consistently.
- **FR-004**: Translator broadcast capture and encoding MUST use 1 channel (`AudioPresets.speech`, 24 kbps, DTX, RED) for Mono and 2 channels (`AudioPresets.musicStereo`) for Stereo.
- **FR-005**: Translator and Audience portals MUST display the active audio mode badge.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of newly created events without explicit override default to Mono.
- **SC-002**: Events can be switched between Mono and Stereo via both Create Event and Edit Event workflows.
- **SC-003**: All tests in `test_mono_stereo_audio.mjs` pass.
