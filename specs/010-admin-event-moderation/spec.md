# Feature Specification: Super Admin Event Moderation (Pause)

**Feature Branch**: `010-admin-event-moderation`

**Created**: 2026-08-01

**Status**: Draft

**Input**: User description: "In case anyone is abusing the system, Super Admin should be able to see the list of events happening in an Organization and choose to Pause an Event. When an event is paused this way, the Translator link and Audience link for that event should show 'The Subscription has paused. Please check with your administrator' instead of their normal function."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Super Admin views an organization's events (Priority: P1)

As the Super Admin, I want to see every event belonging to a specific organization, so I can
identify one to act on if I suspect abuse.

**Why this priority**: Entry point for the moderation action — Story 2 has nothing to target
without this.

**Independent Test**: Can be fully tested by opening an organization's detail view as Super
Admin and confirming every one of its events is listed with enough detail (title, status,
whether it's currently paused by admin) to decide whether to act.

**Acceptance Scenarios**:

1. **Given** an organization with several events, **When** the Super Admin views that
   organization's detail page, **Then** all of its events are listed with title, date, status,
   and admin-pause state.

---

### User Story 2 - Super Admin pauses an abusive event (Priority: P1)

As the Super Admin, I want to pause a specific event, so I can immediately stop translation and
listening on it while I investigate or contact the organization, without suspending the
organization's entire account.

**Why this priority**: This is the actual moderation lever the user asked for — a narrower,
faster tool than suspending the whole organization (`001-org-management`), usable when only one
event is the problem.

**Independent Test**: Can be fully tested by pausing an event with an active broadcast and
confirming the broadcast is stopped immediately, and that a translator or listener trying to use
that event's links afterward sees a clear "paused by administrator" state instead of normal
function.

**Acceptance Scenarios**:

1. **Given** an event with a live broadcast, **When** the Super Admin pauses it, **Then** the
   broadcast is stopped immediately (translator disconnected, session finalized).
2. **Given** a paused event, **When** a translator attempts to log in to any of its rooms,
   **Then** they see "The subscription has paused. Please check with your administrator"
   instead of the normal password entry outcome.
3. **Given** a paused event, **When** an audience member opens any of its rooms' links,
   **Then** they see the same message instead of the normal not-started/live/paused-by-
   translator states.
4. **Given** a paused event, **When** the Super Admin un-pauses it, **Then** normal translator
   and audience function is restored immediately.
5. **Given** an event belonging to Organization A, **When** pausing it, **Then** no other
   organization's events are affected — this is strictly per-event, not per-organization
   (per explicit user instruction).

---

### Edge Cases

- What happens when an event is paused while its Tenant Admin is looking at it? The Tenant
  Admin's own view MUST reflect the paused state too, so they aren't confused by a suddenly-
  broken translator/audience link with no visible explanation on their side.
- What happens if the Tenant Admin tries to End an admin-paused event, or a translator/room
  action is attempted through some other path? Any path that would start/resume translation for
  that event MUST also be blocked while admin-paused — the pause is not only enforced at
  translator/audience login.
- What happens when an already-ended event is paused? This MUST be a harmless no-op for
  practical purposes — an ended event has no active links to protect — but the toggle MUST NOT
  be rejected outright, since a Super Admin may still want the flag set for record-keeping
  before the event later gets un-ended (out of scope) or simply to be safe.
- Is this distinguishable from a Suspended organization's block? Yes — this feature's message is
  specific ("subscription has paused... check with your administrator") and event-scoped,
  distinct from `001-org-management`'s organization-level suspension message.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow a Super Admin to view every event belonging to a specific
  organization, including each event's admin-pause state.
- **FR-002**: The system MUST allow a Super Admin to pause a specific event.
- **FR-003**: Pausing an event MUST immediately finalize any currently active broadcast
  session(s) for that event's rooms and disconnect the translator's real-time connection.
- **FR-004**: While an event is admin-paused, translator login attempts for any of its rooms
  MUST be rejected with a message distinguishable from other rejection reasons (wrong password,
  ended event, suspended/read-only organization): "The subscription has paused. Please check
  with your administrator."
- **FR-005**: While an event is admin-paused, audience access to any of its rooms MUST show the
  same message instead of the normal not-started/live/paused-by-translator states.
- **FR-006**: The system MUST allow a Super Admin to un-pause an event, immediately restoring
  normal translator/audience function.
- **FR-007**: Pausing/un-pausing MUST be scoped to exactly the targeted event — no other event,
  including other events in the same organization, is affected.
- **FR-008**: Every pause/un-pause action MUST be recorded distinguishably from the
  organization's own activity (constitution Principle IV, matching `001-org-management`'s
  `admin_action_log` pattern).
- **FR-009**: The Tenant Admin's own view of a paused event MUST reflect the admin-paused state,
  not just silently break translator/audience access without explanation on their side.

### Key Entities

- **Event**: Already defined (`004-event-management`). This feature adds an admin-controlled
  pause flag, independent of the existing Tenant-Admin-driven `status`
  (`upcoming`/`live`/`ended`) lifecycle.
- **Admin Action Log**: Already defined (`001-org-management`). This feature writes
  `event_pause`/`event_unpause` entries.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of translator/audience access attempts against a paused event's rooms show
  the specified message, not the normal flow.
- **SC-002**: Pausing an event with a live broadcast stops it within one request (no delay
  waiting for a heartbeat or polling interval).
- **SC-003**: 0 instances of pausing one event affecting any other event, in the same or a
  different organization.
- **SC-004**: 100% of pause/un-pause actions are attributable to the acting Super Admin in
  `admin_action_log`.

## Assumptions

- This is additive to `001-org-management` (Super Admin capability), `004-event-management`
  (the `events` entity), `006-translator-broadcast` (login/force-disconnect), and
  `007-audience-listening` (room-state resolution) — no new top-level module, since it's a
  narrow moderation control layered across those four existing features rather than a
  standalone product surface.
- The admin-pause flag is intentionally independent of `events.status` — pausing does not set
  `status = 'ended'`, since the event isn't actually over, it's administratively frozen and
  expected to potentially resume.
