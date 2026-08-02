# Feature Specification: LiveKit Server Configuration Management

**Feature Branch**: `011-livekit-config-management`

**Created**: 2026-08-02

**Status**: Draft

**Input**: User description: "I have self-hosted multiple LiveKit servers. Add functionality to
point any event to a specific LiveKit configuration, instead of storing LiveKit credentials in a
single .env file — maintain them in the database. This should be configurable by Super Admin. By
default Super Admin should be able to map a specific LiveKit config to an organization. If needed
they can also map to a specific event, in case other LiveKit servers are down." Follow-up:
"The Super Admin should be able to Manage LiveKit Services (Add, edit, delete)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Super Admin manages LiveKit server configs (Priority: P1)

As the Super Admin, I want to add, edit, and delete LiveKit server configurations (name, URL, API
key, API secret), so I can register every self-hosted LiveKit server I operate without touching
`.env` or redeploying.

**Why this priority**: Nothing else in this feature is usable without a set of configs to choose
from.

**Independent Test**: Can be fully tested by adding a config, editing its URL/keys, and deleting
one that isn't referenced by any organization or event, all from the Super Admin UI.

**Acceptance Scenarios**:

1. **Given** no configs exist yet beyond the migrated default, **When** the Super Admin adds a
   new LiveKit config, **Then** it appears in the list and becomes selectable for org/event
   mapping.
2. **Given** an existing config, **When** the Super Admin edits its URL or keys, **Then** every
   org/event mapped to it (directly or via default) immediately uses the updated values on its
   next LiveKit interaction — no separate propagation step.
3. **Given** more than one config exists, **When** the Super Admin deletes a non-default config,
   **Then** it is removed and any organization/event that was directly mapped to it falls back to
   the platform default.
4. **Given** exactly one config is marked default, **When** the Super Admin tries to delete it,
   **Then** the deletion is rejected until another config is marked default first (there must
   always be exactly one default so resolution never has nothing to fall back to).

---

### User Story 2 - Super Admin maps an organization to a LiveKit server (Priority: P2)

As the Super Admin, I want to assign a specific LiveKit server to a tenant organization, so that
organization's translation traffic runs on the server I intend for it (e.g. a region-specific
deployment), without affecting other organizations.

**Why this priority**: The primary use case described — organization-level routing — depends on
Story 1's configs existing, but is the main day-to-day lever.

**Independent Test**: Can be fully tested by mapping an organization to a non-default config,
then confirming a translator/audience session for that organization's events connects to that
config's LiveKit URL instead of the platform default.

**Acceptance Scenarios**:

1. **Given** an organization with no explicit mapping, **When** a translator starts broadcasting
   on one of its events, **Then** the session uses the platform default LiveKit config.
2. **Given** an organization explicitly mapped to Config B, **When** a translator starts
   broadcasting on any of its events (with no event-level override), **Then** the session uses
   Config B.
3. **Given** an organization mapped to Config B, **When** the Super Admin clears that mapping,
   **Then** the organization's events fall back to the platform default again.

---

### User Story 3 - Super Admin overrides the LiveKit server for one event (Priority: P3)

As the Super Admin, I want to point a single event at a different LiveKit server than its
organization's default, so I can route around an outage on the organization's usual server
without changing the organization's mapping (which would affect its other events too).

**Why this priority**: A narrower emergency lever on top of Story 2 — valuable, but only needed
once org-level mapping exists.

**Independent Test**: Can be fully tested by mapping one event directly to a different config than
its organization's mapping, and confirming only that event's sessions use the override while
sibling events under the same organization keep using the organization's mapping.

**Acceptance Scenarios**:

1. **Given** an organization mapped to Config B, **When** the Super Admin maps one specific event
   to Config C, **Then** that event's translator/audience sessions use Config C while every other
   event under the same organization still uses Config B.
2. **Given** an event-level override, **When** the Super Admin clears it, **Then** the event falls
   back to its organization's mapping (or the platform default if the organization has none).

---

### Edge Cases

- What happens if a config referenced by an org/event mapping is deleted? The mapping's target
  row (`livekit_config_id`) is cleared (`ON DELETE SET NULL`), and resolution falls through to
  the next level (event → organization → platform default) exactly as if no mapping had been set.
- What happens if no config is marked default (should not normally be reachable, since deleting
  the last default is rejected, but the platform must not silently break if it ever happens)? Any
  LiveKit-dependent action (translator login/start, audience room access) fails clearly rather
  than connecting to an undefined server.
- What happens to a broadcast already in progress on a server whose config just changed? Existing
  LiveKit connections use whatever server they already connected to; only new server-signed
  actions (minting a fresh token, admin-triggered force-disconnect) use the updated config. This
  is an accepted limitation — this is a routing/config feature, not a live-migration feature.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST let a Super Admin create a LiveKit server configuration consisting
  of a name, URL, API key, and API secret.
- **FR-002**: The system MUST let a Super Admin edit an existing configuration's name, URL, API
  key, or API secret.
- **FR-003**: The system MUST let a Super Admin delete a configuration, except the one currently
  marked default.
- **FR-004**: Exactly one configuration MUST be marked as the platform default at all times once
  at least one configuration exists.
- **FR-005**: The system MUST let a Super Admin change which configuration is marked default.
- **FR-006**: The system MUST let a Super Admin map a specific organization to a configuration,
  or clear that mapping (falling back to the platform default).
- **FR-007**: The system MUST let a Super Admin map a specific event to a configuration
  independent of its organization's mapping, or clear that mapping (falling back to the
  organization's mapping, or the platform default if the organization has none).
- **FR-008**: Every LiveKit-dependent server action (translator login/start/pause/resume/end/
  heartbeat, audience room access/token minting/listener count, admin force-disconnect on event
  pause) MUST resolve which configuration to use in this order: the event's own mapping, then its
  organization's mapping, then the platform default.
- **FR-009**: Configuration values MUST be stored in the database, not `.env` — `.env`'s existing
  `LIVEKIT_*` values are only the seed for the initial migrated default configuration and are not
  read at runtime once this feature ships.

### Key Entities

- **LiveKit Config**: A named LiveKit server's connection details (URL, API key, API secret) and
  whether it is the platform default. Stored in plaintext per explicit Super Admin-only decision
  (this table is reachable only via the Super Admin role, same trust boundary as every other
  Super-Admin-only surface in this project).
- **Organization**: Already defined (`001-org-management`/`002-platform-foundation-auth`). Gains
  an optional pointer to a LiveKit Config.
- **Event**: Already defined (`004-event-management`). Gains an optional pointer to a LiveKit
  Config, independent of its organization's pointer.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of LiveKit-dependent actions resolve to the correct configuration per the
  event → organization → default precedence, verified against at least one event-level override,
  one organization-level mapping, and one unmapped (default) case.
- **SC-002**: Adding, editing, or deleting a configuration takes effect on the very next
  LiveKit-dependent request — no redeploy or restart required.
- **SC-003**: It is impossible to end up with zero default configurations while at least one
  configuration exists.
- **SC-004**: 0 remaining runtime reads of `LIVEKIT_URL`/`LIVEKIT_API_KEY`/`LIVEKIT_API_SECRET`
  from `.env` after this feature ships (they are fully superseded by the database).

## Assumptions

- Secrets are stored in plaintext in the database, per explicit Super Admin instruction — this is
  an accepted trade-off, not an oversight; the table is reachable only through the existing
  Super-Admin-only trust boundary (`requireSuperAdmin`), the same boundary every other sensitive
  Super Admin surface in this project already relies on.
- This is additive to `001-org-management` (Super Admin capability + org mapping),
  `004-event-management` (event mapping), `006-translator-broadcast`, and `007-audience-listening`
  (both resolve a config per LiveKit action) — no changes to those modules' own entities beyond
  one new nullable foreign key column each.
- The initial default configuration is seeded once, out-of-band, from the current `.env`
  `LIVEKIT_*` values at migration time, so existing organizations/events keep working with zero
  mapping required on day one.
