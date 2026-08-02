# Feature Specification: Event Management

**Feature Branch**: `004-event-management`

**Created**: 2026-07-30

**Status**: Draft

**Input**: User description: "Event Management (M4 from specs/PROJECT-ROADMAP.md): the hinge module — everything a Tenant Admin does to set up a translated event, and the entity that the future Translator/Audience modules attach to. Scope per the roadmap: create event with title, date/time, location, target languages (§8); enforce plan limits at creation time (active-event count, languages-per-event) server-side per constitution Principle III; view all events (upcoming/live/past) in one list; end an event from the dashboard (stops all its active rooms); the only_assigned_translator_can_broadcast toggle per event (§7.2) is an open reconciliation item per SPEC §14.6/§14.7 and must be flagged, not silently resolved; whether 'Event Co-ordinator' is a distinct role or a Tenant Admin permission subset is also an open decision (SPEC §14.6) that must not be silently assumed."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tenant Admin creates a translated event (Priority: P1)

As a Tenant Admin, I want to create an event with a title, date/time, optional location, and
the languages I need interpreted, so translators and audience members have somewhere to
connect once the event exists.

**Why this priority**: This is the hinge action of the entire product — no Translator or
Audience module can function until an event and its target languages exist.

**Independent Test**: Can be fully tested by creating an event with 2 target languages and
confirming it appears in the events list with the correct title, date, location, and language
count, scoped only to the creating organization.

**Acceptance Scenarios**:

1. **Given** a Tenant Admin on the Create Event page, **When** they submit a title, date/time,
   and at least one target language, **Then** the event is created and appears in their events
   list as Upcoming.
2. **Given** an organization already at its plan's active-event limit, **When** the Tenant
   Admin attempts to create another event, **Then** creation is rejected with a message
   explaining the limit and directing them to upgrade.
3. **Given** an organization creating an event with more target languages than its plan allows
   per event, **When** they attempt to submit, **Then** creation is rejected with a message
   stating the per-event language limit.
4. **Given** a suspended or read-only (lapsed-trial) organization, **When** its Tenant Admin
   attempts to create an event, **Then** creation is rejected with a status-appropriate message
   (per `003-tenant-onboarding`'s distinguishable suspended-vs-trial-ended messaging).

---

### User Story 2 - Tenant Admin views all events in one place (Priority: P1)

As a Tenant Admin, I want to see all of my organization's events — upcoming, live, and past —
in one list, so I can find and manage any event without hunting through separate views.

**Why this priority**: Necessary companion to Story 1; an event that can be created but not
found again has no practical value, and this is also the navigation hub into every other event
action (ending an event, and — once later modules exist — link/room management).

**Independent Test**: Can be fully tested by creating events in different states (upcoming,
live, ended) and confirming all three appear together in one list, correctly labeled, scoped to
the viewing organization only.

**Acceptance Scenarios**:

1. **Given** an organization with upcoming, live, and past events, **When** the Tenant Admin
   opens the events list, **Then** all of them appear together with a clear status label for
   each (Upcoming/Live/Ended).
2. **Given** the events list, **When** the Tenant Admin filters by a status (e.g. "Live"),
   **Then** only events matching that status are shown.
3. **Given** two organizations each have events, **When** either Tenant Admin views their
   events list, **Then** only their own organization's events ever appear.

---

### User Story 3 - Tenant Admin ends an event (Priority: P2)

As a Tenant Admin, I want to end an event from my dashboard, so I can stop all of its active
translation rooms at once when the event is over, rather than trusting each room to wind down
on its own.

**Why this priority**: Important operational control, but only meaningful once events with
active rooms exist (Story 1) and can be found (Story 2), so it is sequenced after both.

**Independent Test**: Can be fully tested by ending a live event and confirming its status
becomes Ended and none of its rooms remain active.

**Acceptance Scenarios**:

1. **Given** a live event, **When** its Tenant Admin selects "End Event" and confirms,
   **Then** the event's status becomes Ended and all of its rooms stop being active.
2. **Given** an event that has already ended, **When** its Tenant Admin attempts to end it
   again, **Then** the action is a clear no-op, not a duplicate transition or error.
3. **Given** an upcoming (not yet started) event, **When** its Tenant Admin ends it early,
   **Then** the event moves directly to Ended (not through a Live state).

---

### User Story 4 - Tenant Admin restricts broadcasting to the assigned translator (Priority: P3)

As a Tenant Admin, I want the option to restrict a room's broadcast access to only the
translator I've specifically assigned to it, so I have tighter control for events where
sharing the password more broadly would be a risk.

**Why this priority**: A meaningful control for security-conscious organizations, but it's an
optional refinement on top of the core create/view/end flow, and its enforcement depends on
the Translator module (M6) that doesn't exist yet — so it's the lowest priority here.

**Independent Test**: Can be fully tested by creating an event with the toggle enabled and
confirming the event record stores that setting; full enforcement (blocking a non-assigned
translator from broadcasting) is verified once M6 exists, not by this feature alone.

**Acceptance Scenarios**:

1. **Given** a Tenant Admin creating or editing an event, **When** they enable "only assigned
   translator can broadcast," **Then** the setting is saved with the event.
2. **Given** the toggle is off (default), **When** the event is created, **Then** the event
   record reflects that anyone with a room's translator link + password would be able to
   broadcast (enforcement itself belongs to M6).

---

### Edge Cases

- What happens when a Tenant Admin submits a create-event request with zero target languages
  selected? The system MUST reject it — a room-less event has nothing for Translator/Audience
  modules to attach to.
- What happens when an event's date/time is in the past at creation time? The system MUST
  still allow it (e.g. logging a past event isn't explicitly prohibited by the source
  material) but MUST NOT mark it "Live" automatically — status transitions are Tenant
  Admin-driven (create → end), not derived purely from the clock, since "Live" genuinely means
  a room is broadcasting, which this feature alone cannot determine before M6 exists.
- What happens if two Tenant Admins from the same organization try to end the same event at
  nearly the same time? The later action MUST be a no-op consistent with Edge Case handling in
  `001-org-management` (last-write-wins, no duplicate/erroring transition).
- What happens when an organization's plan is lowered (by a Super Admin, per
  `001-org-management`) below its current active-event count? Already-running events MUST NOT
  be forcibly ended — only new event creation is blocked until usage falls back within the new
  limit (this mirrors `001-org-management`'s FR-014 exactly, since it's the same underlying
  constraint).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow a Tenant Admin to create an event with a title, date/time,
  optional location, a default speaker language, and one or more target translation languages.
- **FR-002**: The system MUST reject event creation that would exceed the organization's
  plan-defined active-event limit, enforced server-side.
- **FR-003**: The system MUST reject event creation whose selected target-language count
  exceeds the organization's plan-defined per-event language limit, enforced server-side.
- **FR-004**: The system MUST reject event creation with zero target languages selected.
- **FR-005**: The system MUST create one room per selected target language when an event is
  created, each independently addressable for later translator/audience access.
- **FR-006**: The system MUST allow a Tenant Admin to view all of their organization's events
  (upcoming, live, and past) in one list, with each event's current status clearly shown.
- **FR-007**: The system MUST allow filtering the events list by status.
- **FR-008**: The system MUST allow a Tenant Admin to end an event, transitioning it to Ended
  and deactivating all of its rooms.
- **FR-009**: Ending an already-ended event MUST be a no-op reported clearly to the Tenant
  Admin, not a duplicate transition or error.
- **FR-010**: Event creation and ending MUST be rejected for organizations in Suspended or
  Read-only status, with a status-appropriate message (per `003-tenant-onboarding`).
- **FR-011**: The system MUST allow a Tenant Admin to set a per-event "only assigned translator
  can broadcast" flag at creation time; this feature is responsible only for storing that
  setting, not for enforcing it (enforcement is `M6 — Translator Broadcast`'s responsibility).
- **FR-012**: All event data (list, detail, creation, ending) MUST be scoped exclusively to the
  acting Tenant Admin's own organization (tenant isolation, constitution Principle IV).
- **FR-013**: A lowered plan limit MUST NOT forcibly end already-running events; it MUST only
  block new event creation until usage returns within the new limit (consistent with
  `001-org-management` FR-014).

### Key Entities

- **Event**: Already defined by `002-platform-foundation-auth`'s schema (`events` table). This
  feature is the first to actually create/read/update rows in it: `title`, `starts_at`,
  `location`, `default_speaker_language`, `status` (`upcoming` / `live` / `ended`),
  `only_assigned_translator_can_broadcast`.
- **Event Language (Room)**: Already defined (`event_languages` table). This feature creates
  one row per selected target language at event-creation time (FR-005), each requiring a
  translator link token, translator password, and audience link token to satisfy the existing
  schema's non-nullable columns — see Assumptions for how this feature's scope divides from
  `M5 — Link & Room Provisioning`'s.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Tenant Admin can create an event with its target languages in under 2 minutes.
- **SC-002**: 100% of event-creation attempts that would exceed the active-event or
  per-event-language plan limit are rejected server-side, with zero client-side-only
  enforcement.
- **SC-003**: A Tenant Admin can locate any of their organization's events (via the combined
  list, optionally filtered by status) in under 10 seconds.
- **SC-004**: 0 instances of one organization's events being visible to another organization's
  Tenant Admin.
- **SC-005**: 100% of "End Event" actions on an already-ended event return a clear no-op
  response rather than an error or a duplicate state transition.

## Assumptions

- **This feature creates rooms (`event_languages` rows), but `M5 — Link & Room Provisioning`
  owns the full room-management experience.** Because `event_languages.translator_link_token`,
  `translator_password_hash`, and `audience_link_token` are non-nullable in the existing schema,
  this feature must generate initial values for them at event-creation time (satisfying the
  constitution's link-security requirements: securely encoded, not guessable). What this
  feature explicitly does NOT build: QR code generation/display, link regeneration, translator
  password reset, or translator invitation/assignment by email — those remain
  `M5`'s scope per `specs/PROJECT-ROADMAP.md`, and are the reason a Tenant Admin cannot yet
  actually retrieve or share a room's links from this feature alone.
- **The `only_assigned_translator_can_broadcast` toggle (SPECIFICATION.md §7.2) is a genuinely
  open reconciliation item, not silently resolved here.** This feature stores the flag
  (FR-011) because it's a column already on the `events` table, but its *enforcement* — and
  the related open question of whether translator auth should support an optional
  "logged-in/assigned translator only" mode (constitution's Open Product Decisions #5) — is
  explicitly deferred to `M6 — Translator Broadcast`, per the constitution's instruction not to
  implement such a mode as a de facto platform account for translators without revisiting
  Principle II.
- **"Event Co-ordinator" is treated as out of scope for this feature, not decided.** Whether it
  becomes a distinct role or a Tenant Admin permission subset (constitution's Open Product
  Decisions #4, SPECIFICATION.md §14 item 6) remains unresolved; this feature assumes every
  event action is performed by the `tenant_admin` role already defined in
  `002-platform-foundation-auth`, with no new role introduced. If "Event Co-ordinator" is later
  ratified as a distinct role, this feature's authorization checks (currently
  `role === 'tenant_admin'`) would need revisiting — flagged here rather than silently
  designed around.
- Plan limits (active-event count, languages-per-event) reuse the same Basic/Pro/Enterprise
  lookup values already established in `001-org-management`'s implementation
  (SPECIFICATION.md §6), not a new source of truth.
- "Live" status is not derived automatically from the event's date/time passing — per the Edge
  Cases, it requires an actual broadcasting room, which is `M6`'s concern. This feature only
  supports the Tenant-Admin-driven transitions `upcoming → ended` (via End Event); a future
  module transitions `upcoming → live` when a translator actually starts broadcasting.
