# Feature Specification: Translator Broadcast

**Feature Branch**: `006-translator-broadcast`

**Created**: 2026-08-01

**Status**: Draft

**Input**: User description: "Translator Broadcast (M6 from specs/PROJECT-ROADMAP.md): the private, password-protected page a translator uses to broadcast live interpreted audio into a room created by 004-event-management and revealed by 005-link-provisioning. Scope per the roadmap: translator link entry with password auth into a specific room, no platform account; Start/Pause/Resume broadcasting where Pause mutes audio without dropping the connection (constitution Principle V); live listener count display and a session minute timer; wire broadcast start/stop/pause into broadcast_sessions (started_at, ended_at, paused_seconds, minutes_translated); roll minutes_translated into usage_ledger; auto-stop translation when the org's monthly minute cap is hit, with a notification. The translator auth model (password-only vs. an optional 'only logged-in/assigned translator can broadcast' mode) is an open decision per SPEC.md §14/§9 and constitution's Open Product Decisions #5 — 004-event-management already stores the only_assigned_translator_can_broadcast toggle but deferred its enforcement to this module; this spec must reconcile it without creating a translator platform account (constitution Principle II)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Translator enters their room via link and password (Priority: P1)

As a translator, I want to open my private link and enter the password I was given, so I can
access my specific room without needing to create an account.

**Why this priority**: Every other capability in this feature is unreachable without this —
it's the entry gate.

**Independent Test**: Can be fully tested by opening a room's translator link, entering the
correct password, and confirming access to that room's broadcast screen; entering an incorrect
password is rejected without revealing whether the link itself is valid.

**Acceptance Scenarios**:

1. **Given** a valid translator link, **When** the translator enters the correct password,
   **Then** they are taken to the broadcast screen for that specific event/language room.
2. **Given** a valid translator link, **When** the translator enters an incorrect password,
   **Then** access is denied with a generic error.
3. **Given** an event that has ended, or an organization that is suspended or read-only, **When**
   a translator attempts to enter via a link belonging to it, **Then** access is denied with a
   message explaining why broadcasting isn't currently available.
4. **Given** an event with `only_assigned_translator_can_broadcast` enabled and a translator
   already assigned to that room, **When** someone enters the correct password but a different
   email than the assigned translator's, **Then** access is denied — the toggle's enforcement
   (Assumptions).

---

### User Story 2 - Translator starts, pauses, resumes, and ends a broadcast (Priority: P1)

As a translator, I want to start broadcasting my live interpretation, pause it when I need a
break, resume without losing my connection, and end it when I'm done, so listeners hear a
continuous, controllable audio stream.

**Why this priority**: This is the core value delivery of the entire product — a translator
actually being heard.

**Independent Test**: Can be fully tested by starting a broadcast, confirming listeners
(verified via the underlying audio transport) receive audio, pausing and confirming audio
stops while the connection remains live (no reconnect required on resume), resuming and
confirming audio flows again, then ending and confirming the session is closed.

**Acceptance Scenarios**:

1. **Given** a translator on their room's broadcast screen, **When** they select Start,
   **Then** their microphone audio begins streaming to the room.
2. **Given** an active broadcast, **When** the translator selects Pause, **Then** outgoing
   audio mutes but the underlying connection is not dropped (constitution Principle V).
3. **Given** a paused broadcast, **When** the translator selects Resume, **Then** audio resumes
   without the translator or any listener needing to reconnect.
4. **Given** an active or paused broadcast, **When** the translator selects End, **Then** the
   broadcast stops and the session is finalized.

---

### User Story 3 - Session timer, listener count, and usage accrual (Priority: P1)

As a translator, I want to see how long I've been broadcasting and how many people are
listening, and as the platform, minutes actually translated must be tracked and counted
against the organization's plan.

**Why this priority**: Directly implements constitution Principle III (server-enforced plan
limits) — without accurate minute tracking, the entire subscription/usage model
(`003-tenant-onboarding`'s dashboard, `001-org-management`'s oversight) has nothing real to
show. Bundled with Story 2 in priority since it's the same session lifecycle.

**Independent Test**: Can be fully tested by running a broadcast for a known duration with a
known pause, ending it, and confirming `broadcast_sessions.minutes_translated` reflects active
(non-paused) time and that a corresponding `usage_ledger` row is created for the organization's
current billing period.

**Acceptance Scenarios**:

1. **Given** an active broadcast, **When** the translator views their screen, **Then** a
   running session timer and a live listener count are both visible.
2. **Given** a broadcast that ran for 10 minutes with 2 minutes paused, **When** it ends,
   **Then** `minutes_translated` reflects approximately 8 minutes, not 10.
3. **Given** a broadcast that just ended, **When** the organization's usage is next viewed
   (`003-tenant-onboarding`'s dashboard), **Then** the newly-accrued minutes are reflected.

---

### User Story 4 - Broadcast auto-stops at the organization's monthly minute cap (Priority: P2)

As the platform, I want to automatically stop a translator's broadcast when the organization's
monthly minute cap is reached, with a clear notification, so plan limits are enforced even
during an in-progress session, not only at start time.

**Why this priority**: Directly required by constitution Principle III ("When the monthly
minute cap is reached, active translation MUST be stopped server-side"), but it's a safety-net
on top of Stories 1-3's core broadcast loop, so it's sequenced after them.

**Independent Test**: Can be fully tested by broadcasting on an organization already near its
monthly cap, confirming the session is force-stopped server-side once the cap is crossed, and
that the translator sees a clear notification explaining why.

**Acceptance Scenarios**:

1. **Given** an organization whose accrued usage plus the current session's elapsed minutes
   would cross its monthly cap, **When** that threshold is crossed, **Then** the broadcast is
   stopped server-side and the session finalized as if the translator had ended it.
2. **Given** a broadcast that was auto-stopped, **When** the translator's screen next checks
   in, **Then** they see a clear notification that the monthly limit was reached, not a silent
   disconnect or a generic error.
3. **Given** an organization already at its monthly cap, **When** a translator attempts to
   Start a new broadcast, **Then** the start itself is rejected up front with the same
   explanation, rather than starting and immediately auto-stopping.

---

### Edge Cases

- What happens when a translator's browser loses network connectivity mid-broadcast? The
  session's `ended_at` MUST eventually be finalized (not left open indefinitely) once the
  underlying connection is confirmed dropped, so usage accrual and the room's "broadcasting"
  status don't stay incorrectly stuck.
- What happens when a translator tries to Start a broadcast for a room whose event has already
  ended (e.g. ended by the Tenant Admin from another tab, per `004-event-management`)? Start
  MUST be rejected with a clear message.
- What happens when a Tenant Admin regenerates the audience link (`005-link-provisioning`)
  while a broadcast is live? This feature doesn't control listener connections directly
  (that's `M7`'s), but pausing/ending a translator's own broadcast MUST remain unaffected by an
  audience-link change on the same room.
- What happens if two people somehow start a broadcast for the same room at once (e.g. two
  browser tabs with the same password)? The system MUST NOT create two concurrent
  `broadcast_sessions` rows for the same room — a second Start attempt while one is already
  active MUST be rejected or treated as resuming the existing session, not duplicated.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST authenticate a translator into a specific room using only that
  room's link token and password — no platform account is created or required.
- **FR-002**: The system MUST reject translator access to a room whose event has ended or whose
  organization is suspended or read-only, with a message explaining why.
- **FR-003**: The system MUST allow an authenticated translator to Start broadcasting, which
  begins streaming their audio to the room.
- **FR-004**: The system MUST allow a broadcasting translator to Pause, which mutes outgoing
  audio without closing the underlying connection.
- **FR-005**: The system MUST allow a paused translator to Resume without requiring reconnection.
- **FR-006**: The system MUST allow a translator to End their broadcast, finalizing the session.
- **FR-007**: The system MUST display a running session timer and a live listener count to the
  broadcasting translator.
- **FR-008**: The system MUST record `broadcast_sessions.started_at`, `ended_at`,
  `paused_seconds`, and `minutes_translated` (active time only, excluding paused duration) for
  every broadcast.
- **FR-009**: The system MUST roll a session's `minutes_translated` into `usage_ledger` for the
  organization's current billing period when the session ends.
- **FR-010**: The system MUST reject a Start attempt if the organization's accrued usage is
  already at or above its monthly minute cap.
- **FR-011**: The system MUST stop an in-progress broadcast server-side the moment accrued
  usage (including the current session's elapsed active time) reaches the organization's
  monthly minute cap, and MUST notify the translator clearly that this happened.
- **FR-012**: When an event's `only_assigned_translator_can_broadcast` is enabled, the system
  MUST additionally require the entering translator's email to match the room's assigned
  translator (`005-link-provisioning`'s `translator_assignments`) before granting access — see
  Assumptions for why this is the chosen enforcement shape.
- **FR-013**: The system MUST NOT allow two concurrent active broadcast sessions for the same
  room.

### Key Entities

- **Broadcast Session**: Already defined (`broadcast_sessions` table). This feature is the
  first to create/update rows in it across the full Start→Pause→Resume→End lifecycle.
- **Event Language (Room)**: Already defined; this feature reads its tokens/password hash for
  auth (`004`/`005`) and updates its `status` to reflect broadcasting state.
- **Usage Ledger**: Already defined; this feature is the first to actually write rows to it
  from real session activity (previous features only read/rolled up existing rows).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A translator can go from opening their link to broadcasting live audio in under
  30 seconds, given a correct password.
- **SC-002**: 100% of Pause actions mute audio without a connection drop (zero reconnects
  required to Resume).
- **SC-003**: Recorded `minutes_translated` for a session is within a small, consistent margin
  of actual active (non-paused) broadcast duration.
- **SC-004**: 100% of broadcasts on an organization that crosses its monthly minute cap are
  stopped server-side within a short, bounded delay of the cap being reached — never left
  running indefinitely over the limit.
- **SC-005**: 0 instances of two concurrent active sessions for the same room.

## Assumptions

- **Real-time audio transport uses the project's designated LiveKit deployment**
  (constitution's Technology Stack: "self-hosted LiveKit"). Connection credentials are supplied
  via environment configuration, consistent with how Supabase credentials are handled
  (`002-platform-foundation-auth`'s environment-management requirement) — this feature does not
  choose or provision the LiveKit deployment itself, only integrates against it.
- **`only_assigned_translator_can_broadcast` enforcement (constitution Open Product Decision
  #5) is resolved here as an email-confirmation check, not a login/account requirement.** A
  translator entering a gated room must additionally provide the email address matching that
  room's `translator_assignments` entry. This is deliberately *not* a persistent
  logged-in-translator account — no credentials are issued, no session persists beyond the
  room, and Translators still get no row in `users` (constitution Principle II remains intact).
  This is the concrete design decision this module makes to resolve the open item, flagged here
  rather than silently deferred again, since `004-event-management` explicitly left it to this
  module.
- **Listener count is sourced from the real-time audio transport's room participant count**
  (translator excluded), and will be most accurate once `M7 — Audience Listening` actually
  joins listeners to the same room; before `M7` exists, this feature reports whatever the
  transport currently shows (typically 0), which is honest best-effort, not a fabricated number.
- **Auto-stop and cap-checking are evaluated on session start and via periodic check-ins from
  the translator's active session** (not a server-side scheduled job), consistent with the
  lazy-evaluation pattern already established by `003-tenant-onboarding`'s
  `ensureReadOnlyIfLapsed()` — this avoids new scheduled infrastructure (constitution Principle
  VI) while still bounding how long an over-cap broadcast can run (SC-004's "short, bounded
  delay" is a function of that check-in interval, not instantaneous).
- Translator identity for the email-confirmation check (FR-012) is not itself authenticated
  beyond matching the on-file email — this is a deliberately lightweight gate consistent with
  the "not a platform account" constraint, not equivalent-strength to real login.
