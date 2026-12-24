# Feature Specification: Event-Specific Default Translator Password

**Feature Branch**: `003-event-translator-password`

**Created**: 2026-12-24

**Status**: Approved for Implementation

**Input**: User description: "Ensure Translators always has default password for that event specific incase if they access the translator link anonymously"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every Event Always Has a Default Translator Password (Priority: P1)

As an Organization Admin, whenever I create an event (or view any existing event), it automatically has an event-specific default translator password that I can view, copy, share with translators, or customize.

**Why this priority**: Guarantees no event is ever left unprotected or without a shareable translator access code.

**Independent Test**: Create a new event without entering a password; verify the returned event includes a non-empty, event-specific default password (`translator_password` / `translatorPassword`). Confirm existing events without a stored password also resolve a consistent default password.

**Acceptance Scenarios**:

1. **Given** an admin creates a new event without specifying a translator password, **When** the event is saved, **Then** the system auto-generates and stores a unique, event-specific default translator password.
2. **Given** an admin specifies a custom translator password during event creation or editing, **When** saved, **Then** the custom password replaces the default and becomes the active access code for that event's translator rooms.
3. **Given** an admin clears the password field when editing an event, **When** saved, **Then** the event falls back to / regenerates a non-empty event-specific default password (it can never be blank).

---

### User Story 2 - Anonymous Translators Must Enter the Event Password (Priority: P1)

As a platform owner, when someone opens a translator room link (`/translator/room/<token>`) anonymously (without an authenticated Admin/Super Admin session for that organization), they must enter the event's translator password before receiving broadcast credentials.

**Why this priority**: Protects live broadcasts from unauthorized audio publishing if a translator link is forwarded or exposed.

**Independent Test**: Call `/api/livekit/translator-token` anonymously with no password (expect `401`, `requiresPassword: true`, no LiveKit token), with a wrong password (expect `401`, no token), and with the event's valid password (expect `200`, valid LiveKit token).

**Acceptance Scenarios**:

1. **Given** an anonymous user opens a translator room URL, **When** the page loads, **Then** they see a branded **Translator Access Password** prompt (showing event title, language, and organization name) and no broadcast token is minted yet.
2. **Given** the anonymous user enters an incorrect password, **When** they submit, **Then** access is denied with a clear error message and no broadcast token is issued.
3. **Given** the anonymous user enters the valid event translator password, **When** they submit, **Then** they enter the live translator console and can broadcast audio normally.

---

### User Story 3 - Org Admin View, Copy & Invite Sharing (Priority: P2)

As an Organization Admin, I want to view and copy each event's translator password directly on the event card and inside the translator invite modal so sharing access with human translators is effortless.

**Why this priority**: Minimizes friction when distributing booth links and passwords before a live event.

**Independent Test**: In `/dashboard`, confirm the event card displays a masked/toggleable or copyable Translator Password control, and the Create/Edit Event modals allow setting or updating it.

**Acceptance Scenarios**:

1. **Given** an admin views an event in `/dashboard`, **When** they click Copy Password, **Then** the event's translator password is copied to the clipboard.
2. **Given** an admin opens the Translator Email Invite modal, **Then** the event's translator password is shown alongside the booth invite link.

### Edge Cases

- Audience portals (`/listen/<token>`, `GET /api/audience/event/<token>`, `POST /api/livekit/audience-token`) must **never** expose the event's translator password.
- Unauthenticated `POST /api/livekit/translator-token` error responses must **never** leak the event's translator password.
- Existing events created prior to this migration must still seamlessly resolve a consistent event-specific default password even if the database column has not been migrated yet.
- An authenticated Organization Admin belonging to the event's organization (or a Super Admin) may open the translator booth directly without being blocked by the password prompt.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST guarantee every event always has a non-empty, event-specific translator password (`translator_password` / `translatorPassword`).
- **FR-002**: If an event is created without an explicit password (or cleared on edit), the system MUST auto-generate/derive an event-specific default password (e.g., `VNX-XXXXXX`).
- **FR-003**: Admins MUST be able to view, copy, and update an event's translator password in `/dashboard`.
- **FR-004**: Anonymous requests to `/api/livekit/translator-token` without a valid matching event translator password MUST be rejected with HTTP `401` and `requiresPassword: true`, without minting a LiveKit token.
- **FR-005**: The `/translator/room/[token]` page MUST present a clean password gate when the server responds with `requiresPassword: true` and let translators enter the booth upon valid submission.
- **FR-006**: Authenticated Organization Admins (scoped to the event's org) and Super Admins MAY bypass the anonymous password prompt.
- **FR-007**: Audience endpoints and unauthenticated translator error responses MUST NEVER include `translator_password` / `translatorPassword`.

### Key Entities

- **Event**: Adds `translator_password` (`translatorPassword` alias) — required non-empty event-specific password for anonymous translator access.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of newly created and legacy events return a non-empty translator password in the admin dashboard.
- **SC-002**: 100% of anonymous translator-token requests with missing or invalid passwords are rejected without issuing a LiveKit JWT.
- **SC-003**: 0% leakage of `translator_password` in audience APIs or unauthenticated translator responses.
- **SC-004**: An anonymous translator with the valid password unlocks the booth in under 10 seconds.

## Assumptions

- Password verification uses constant-time comparison on the server.
- Existing `translator_password` values are stored per event so Org Admins can view/share them with human translators.
- Password length minimum when manually edited is 4 characters (trimmed); empty input reverts to an auto-generated default.
