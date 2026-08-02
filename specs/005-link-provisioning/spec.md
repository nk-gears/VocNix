# Feature Specification: Link & Room Provisioning

**Feature Branch**: `005-link-provisioning`

**Created**: 2026-07-31

**Status**: Draft

**Input**: User description: "Link & Room Provisioning (M5 from specs/PROJECT-ROADMAP.md): turns an event's rooms (created by 004-event-management) into something a Tenant Admin can actually use and share. Scope per the roadmap: reveal each room's translator link and audience link; generate a QR code for each audience link; regenerate the audience link (rotating its token, immediately invalidating the previous one); reset a room's translator password without affecting the audience link; assign a translator to a room and send an invite (SPEC.md §7.2). The audience link expiry model (fixed +24h vs. permanent vs. configurable per event) is an open decision per SPEC.md §14 item 3 / the constitution's Open Product Decisions section and must be flagged, not silently resolved."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tenant Admin retrieves a room's links and QR code (Priority: P1)

As a Tenant Admin, I want to see the translator link and audience link for each language room
in my event, with a QR code for the audience link, so I can actually share them with my
interpreter and my audience.

**Why this priority**: `004-event-management` creates rooms but deliberately does not expose
their links anywhere — without this story, a created room is unusable. This is the single most
valuable capability in this feature.

**Independent Test**: Can be fully tested by opening an event with rooms and confirming each
room displays a copyable translator link, a copyable audience link, and a scannable QR code
encoding the audience link.

**Acceptance Scenarios**:

1. **Given** an event with 3 language rooms, **When** the Tenant Admin opens the event detail
   page, **Then** each room shows its own translator link and audience link, distinct from the
   other rooms'.
2. **Given** a room's audience link, **When** the Tenant Admin views it, **Then** a QR code
   encoding that same link is displayed alongside it.
3. **Given** a Tenant Admin viewing their own event, **When** they inspect the link values,
   **Then** no organization name, event name, or room identifier is visible in plain form in
   either link (constitution Principle II).

---

### User Story 2 - Tenant Admin regenerates a compromised or over-shared audience link (Priority: P2)

As a Tenant Admin, I want to regenerate a room's audience link, so I can invalidate a link
that's been shared too widely or leaked, without disrupting the translator or other rooms.

**Why this priority**: An important safety valve, but only needed after Story 1 makes links
visible/shareable in the first place — you can't need to invalidate a link you can't yet see.

**Independent Test**: Can be fully tested by regenerating a room's audience link and confirming
the old link no longer resolves to that room while a new one does, with the translator link
and other rooms unaffected.

**Acceptance Scenarios**:

1. **Given** a room's current audience link, **When** the Tenant Admin selects "Regenerate
   link" and confirms, **Then** a new audience link is issued immediately and the previous one
   no longer grants access to that room.
2. **Given** a room whose audience link was just regenerated, **When** the Tenant Admin checks
   that room's translator link, **Then** it is unchanged.
3. **Given** an event with multiple rooms, **When** one room's audience link is regenerated,
   **Then** every other room's links are unaffected.

---

### User Story 3 - Tenant Admin resets a translator's password (Priority: P2)

As a Tenant Admin, I want to reset a room's translator password, so I can recover from a
forgotten or leaked password without disturbing the audience link listeners already have.

**Why this priority**: Same "safety valve after visibility" reasoning as Story 2, and reuses
the same room-detail surface, so it's sequenced alongside it.

**Independent Test**: Can be fully tested by resetting a room's translator password and
confirming the previous password no longer authenticates while a newly-issued one does, with
the room's audience link and translator link URL both unchanged.

**Acceptance Scenarios**:

1. **Given** a room's translator password, **When** the Tenant Admin selects "Reset password"
   and confirms, **Then** a new password is issued and the previous one no longer works.
2. **Given** a translator password reset, **When** the Tenant Admin checks the room's
   translator link URL and the room's audience link, **Then** both are unchanged.

---

### User Story 4 - Tenant Admin assigns a translator to a room (Priority: P3)

As a Tenant Admin, I want to assign a specific translator (by name and email) to a room, so I
have a record of who is responsible for interpreting that language and can reuse the same
person across future events.

**Why this priority**: Valuable for organizing recurring interpreters, but the room is
independently usable via Stories 1-3 without a formal assignment (anyone with the translator
link + password can broadcast, per the default `only_assigned_translator_can_broadcast = false`
from `004-event-management`), so this is the lowest priority.

**Independent Test**: Can be fully tested by assigning a translator's name and email to a room
and confirming the assignment appears on the room, and that the same translator can be
reused (by search/selection) when assigning them to a different room later.

**Acceptance Scenarios**:

1. **Given** a room with no assigned translator, **When** the Tenant Admin enters a translator's
   name and email and confirms, **Then** the translator is recorded and shown as assigned to
   that room, and an invite payload (the room's translator link and current password) is
   produced for the Tenant Admin to send them.
2. **Given** a translator already in the organization's directory (assigned to a past event),
   **When** the Tenant Admin assigns a new room, **Then** they can select that existing
   translator by email instead of re-entering their details.
3. **Given** a room with an already-assigned translator, **When** the Tenant Admin assigns a
   different translator to the same room, **Then** the prior assignment is replaced, not
   duplicated.

---

### Edge Cases

- What happens when a Tenant Admin regenerates a room's audience link while listeners are
  actively connected via the old one? This feature only governs link issuance/invalidation;
  whether already-connected listeners are disconnected is a broadcast-transport concern
  (`M6`/`M7`), out of scope here — this feature guarantees only that the *old link stops
  granting new access*.
- What happens when a Tenant Admin tries to view/regenerate/reset a room belonging to another
  organization's event? Access MUST be denied (tenant isolation, constitution Principle IV).
- What happens when a translator is assigned to a room that already has a different translator
  assigned? The new assignment MUST replace the old one, not create a second concurrent
  assignment (the schema's `event_language_id` is unique per `translator_assignments` row).
- What happens when the same translator email is used across two different rooms/events for
  the same organization? The system MUST reuse the existing `translators` directory entry
  rather than creating a duplicate.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST display each room's translator link and audience link to the
  Tenant Admin, scoped to events belonging to their own organization.
- **FR-002**: The system MUST generate and display a QR code encoding each room's audience
  link.
- **FR-003**: The system MUST allow the Tenant Admin to regenerate a room's audience link,
  immediately invalidating the previous token so it no longer grants access.
- **FR-004**: Regenerating a room's audience link MUST NOT change that room's translator link
  or any other room's links.
- **FR-005**: The system MUST allow the Tenant Admin to reset a room's translator password,
  immediately invalidating the previous password.
- **FR-006**: Resetting a room's translator password MUST NOT change that room's translator
  link URL or its audience link.
- **FR-007**: The system MUST allow the Tenant Admin to assign a translator (name + email) to
  a room, reusing an existing organization-scoped translator directory entry when the email
  matches one already on file, and replacing (not duplicating) any prior assignment for that
  room.
- **FR-008**: All link/room/translator-assignment actions MUST be scoped exclusively to events
  belonging to the acting Tenant Admin's own organization.
- **FR-009**: Newly-issued audience links and translator passwords MUST follow the same secure,
  unguessable generation approach already established in `004-event-management` (no
  organization/event/room identifiers encoded in the link).

### Key Entities

- **Event Language (Room)**: Already defined (`event_languages` table, created by
  `004-event-management`). This feature reads and rotates `translator_link_token` (read-only
  here — never regenerated by this feature, only its password), `translator_password_hash`
  (reset), and `audience_link_token` (regenerated).
- **Translator**: Already defined (`translators` table) — an organization-scoped directory
  entry (`name`, `email`). This feature is the first to create/read rows in it.
- **Translator Assignment**: Already defined (`translator_assignments` table) — links a
  `translator` to a specific room (`event_language_id`, unique per room). This feature creates
  and replaces these rows.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Tenant Admin can retrieve a room's translator link, audience link, and QR code
  within one screen, with no additional navigation, in under 10 seconds.
- **SC-002**: 100% of regenerated audience links stop granting access via their previous token
  immediately (verified on the very next access attempt).
- **SC-003**: 100% of reset translator passwords stop authenticating via the previous password
  immediately.
- **SC-004**: 0 instances of a link/room/translator-assignment action succeeding against
  another organization's event.
- **SC-005**: A Tenant Admin can assign a translator to a room in under 1 minute, reusing an
  existing directory entry when applicable without re-typing their details.

## Assumptions

- **Actual email delivery is out of scope for this feature.** SPECIFICATION.md §7.2 describes
  "an email sent to translator" on assignment. Introducing a transactional email provider is a
  stack addition the constitution requires be deliberate (Principle VI — lean, Supabase-native
  stack; no new service without amendment). This feature instead returns the invite payload
  (the room's translator link and current password) directly in the assignment response, for
  the Tenant Admin to copy/share themselves — actual automated email delivery is deferred to a
  follow-up decision, not silently built with an ad hoc new dependency.
- **Audience link expiry timing remains genuinely unresolved, not silently assumed.**
  SPECIFICATION.md §9 states a default (event date + 24 hours) but §14 item 3 explicitly leaves
  open whether it should instead be permanent or configurable per event. This feature computes
  and stores no expiry timestamp at all — expiry enforcement (checking a link against
  `events.starts_at` + 24h, or any alternative) is left to whichever module actually serves the
  audience link (`M7 — Audience Listening`), since this feature only issues/rotates tokens and
  does not itself gate access. This defers the decision rather than baking one interpretation
  into token issuance now.
- Translator link tokens are never regenerated by this feature — only the room's password
  rotates. If a translator's *link itself* (not just password) needs invalidating, that would
  require a new capability this feature doesn't define, since the reviewed mock only exposes
  "Reset password" for translator links (vs. "Regenerate link" for audience links).
- QR code generation is a client-side rendering concern (encoding the already-issued audience
  link URL), not a stored artifact — no new schema/storage needed.
