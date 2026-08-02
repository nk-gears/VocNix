# Feature Specification: Audience Listening

**Feature Branch**: `007-audience-listening`

**Created**: 2026-07-31

**Status**: Draft

**Input**: User description: "Audience Listening (M7 from specs/PROJECT-ROADMAP.md): the public, no-signup page a listener uses to hear a translator's live interpreted audio from 006-translator-broadcast. Scope per the roadmap: audience link entry with no auth, language selection, seeing available languages for the event; Play/Stop audio controls; periodic listener-count sampling into listener_snapshots for live counts and dashboard charts; a graceful state when the translator hasn't started broadcasting yet or is paused. Per explicit user instruction: a listener's identity must persist across page refreshes using a browser-local UUID (e.g. localStorage), reused as the audience participant identity, so refreshing the page doesn't spawn a new participant/inflate listener counts — this applies the same reasoning already applied to 006-translator-broadcast's stable translator identity."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Listener opens an audience link and picks their language (Priority: P1)

As an audience member, I want to open a shared audience link, see the event and the languages
available, and choose mine, so I can start listening without creating an account.

**Why this priority**: Entry point for every other capability — nothing else in this feature
is reachable without it.

**Independent Test**: Can be fully tested by opening a room's audience link and confirming the
event name, that room's language, and every other language available for the same event are
all shown, with no sign-up step anywhere.

**Acceptance Scenarios**:

1. **Given** a valid audience link, **When** a listener opens it, **Then** they see the event
   name and the language that link corresponds to.
2. **Given** an event with multiple translated languages, **When** a listener views the language
   options, **Then** every language currently available for that event is listed, and selecting
   a different one takes them to that language's listening screen.
3. **Given** an invalid or expired audience link, **When** someone opens it, **Then** they see a
   clear message rather than a broken page.

---

### User Story 2 - Listener plays and stops live translated audio (Priority: P1)

As an audience member, I want to tap Play to start hearing the live interpretation and Stop
when I'm done, so I control my own listening experience.

**Why this priority**: This is the entire point of the audience experience — actually hearing
the translation.

**Independent Test**: Can be fully tested by tapping Play while a translator is actively
broadcasting and confirming audio is heard, then tapping Stop and confirming it stops.

**Acceptance Scenarios**:

1. **Given** a room whose translator is actively broadcasting, **When** the listener taps Play,
   **Then** they hear the live translated audio.
2. **Given** audio is playing, **When** the listener taps Stop, **Then** playback stops.
3. **Given** a listener has Play active, **When** they switch to a different language (Story
   1), **Then** they hear that language's audio instead, not a mix of both.

---

### User Story 3 - Listener sees a graceful state when no one is broadcasting (Priority: P2)

As an audience member, I want a clear message when the translator hasn't started yet or is
currently paused, so I understand what's happening instead of hearing silence and assuming
something is broken.

**Why this priority**: Directly protects the credibility of Story 2's core experience — without
this, "translator paused for a moment" looks indistinguishable from "the product is broken."

**Independent Test**: Can be fully tested by opening a room before the translator has started,
confirming a clear waiting message instead of a Play button; then having the translator start,
confirming the message changes to allow Play; then having the translator pause, confirming a
distinct "paused" message is shown to an already-listening audience member.

**Acceptance Scenarios**:

1. **Given** a room where the translator has not yet started broadcasting, **When** a listener
   opens the audience link, **Then** they see a message indicating translation hasn't started,
   not an active Play control.
2. **Given** a listener is actively listening, **When** the translator pauses, **Then** the
   listener sees a clear "paused" indication distinct from "not started yet."
3. **Given** a translator resumes after a pause, **When** an already-connected listener is
   still on the page, **Then** audio resumes without the listener needing to press Play again.

---

### User Story 4 - Live listener count is tracked and displayed (Priority: P3)

As an audience member, I want to see roughly how many others are listening, and as the
platform, listener counts must be sampled over time for the Tenant Admin's dashboards.

**Why this priority**: A nice-to-have social-proof display for listeners and a data feed for
dashboards elsewhere in the product, but not required for the core listen experience itself, so
it's the lowest priority here.

**Independent Test**: Can be fully tested by having several listeners connected to the same
room and confirming the displayed count reflects them, and that periodic samples accumulate in
`listener_snapshots` for that room.

**Acceptance Scenarios**:

1. **Given** multiple listeners connected to the same room, **When** any of them view the
   screen, **Then** they see an approximate current listener count.
2. **Given** a room has had listeners over time, **When** its samples are inspected, **Then**
   `listener_snapshots` contains periodic count entries for that room.
3. **Given** a listener refreshes their page, **When** they reconnect, **Then** they are
   recognized as the same participant, not counted as an additional listener (per this
   feature's persistent-identity requirement).

---

### Edge Cases

- What happens when a listener's audience link belongs to an event that has ended? They MUST
  see a clear "this event has ended" message, not a broken Play control or a silent failure.
- What happens when a listener's browser has no `localStorage` available (e.g. private
  browsing restrictions)? A session-scoped identity MUST still be generated so the current
  page load works correctly; only cross-refresh persistence is best-effort, not letting/
  breaking listening itself.
- What happens when the same listener opens the same audience link in two separate tabs? Each
  tab gets its own participant, since `localStorage` is shared per browser but each tab makes
  its own connection — this feature does not attempt to de-duplicate across simultaneous tabs,
  only across sequential refreshes of the same tab/session.
- What happens when a Tenant Admin regenerates the audience link (`005-link-provisioning`)
  while listeners are connected via the old one? Already-connected listeners' live connections
  are a broadcast-transport concern this feature doesn't control retroactively; the guarantee
  this feature and `005` make is that the *old link stops granting new access* — not that
  already-connected sessions are forcibly dropped.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow anyone with a valid audience link to view the event name
  and that link's language without creating an account.
- **FR-002**: The system MUST show every language currently available for that event, allowing
  the listener to switch to any of them.
- **FR-003**: The system MUST show a clear message, not a broken page, when an audience link is
  invalid or its event has ended.
- **FR-004**: The system MUST allow a listener to Play live translated audio when the room's
  translator is actively broadcasting.
- **FR-005**: The system MUST allow a listener to Stop playback at any time.
- **FR-006**: The system MUST show a distinct, clear state when the translator has not yet
  started broadcasting, versus when the translator is actively broadcasting, versus when the
  translator has paused.
- **FR-007**: A listener already connected when the translator resumes from pause MUST hear
  audio resume without needing to press Play again.
- **FR-008**: The system MUST display an approximate live listener count for the room.
- **FR-009**: The system MUST periodically sample listener counts into `listener_snapshots` for
  each room with an active broadcast.
- **FR-010**: A listener's identity MUST persist across page refreshes of the same browser
  session (via a browser-local identifier), so a refresh is recognized as the same participant
  rather than creating a new one and inflating the listener count.

### Key Entities

- **Event Language (Room)**: Already defined. This feature reads `audience_link_token`,
  `language_code`, `status` (to derive the not-started/live/paused state, Story 3), and reads
  sibling rooms sharing the same `event_id` for the language switcher (Story 1).
- **Listener Snapshot**: Already defined (`listener_snapshots` table). This feature is the
  first to write rows to it.
- **Broadcast Session**: Already defined (`006-translator-broadcast`'s entity). This feature
  only reads room `status` (derived from it), never writes to it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A listener can go from opening their link to hearing audio (given an active
  broadcast) in under 15 seconds.
- **SC-002**: 100% of audience-link openings before a translator has started, or during a
  pause, show the correct distinct graceful state rather than a silent/broken Play control.
- **SC-003**: 0 instances of a single browser session (without an intervening refresh) being
  counted as more than one listener.
- **SC-004**: A refreshed listener session is recognized as the same participant in at least
  the common case (browser with working `localStorage`), not counted as an additional listener.
- **SC-005**: `listener_snapshots` accumulates at least one sample per active room within any
  rolling one-minute window while a broadcast is live.

## Assumptions

- **Reconciling the mock's shared per-event audience link with the actual per-room
  `audience_link_token` schema.** The reviewed mock (`mock/tenant-admin/event-detail.html`)
  shows what looks like one audience link reused across a room's sibling languages via a
  `?lang=` query parameter, but the schema (`002-platform-foundation-auth`,
  confirmed by `004`/`005`) gives each room its own distinct `audience_link_token`. This feature
  keeps the schema as the source of truth (no schema change): opening any one room's audience
  link resolves that room directly, and the "choose your language" screen (Story 1) is
  implemented as a switcher across that event's *sibling* rooms — each with its own token —
  rather than one shared per-event link with a query parameter. This preserves each language's
  independent regenerate/reset lifecycle from `005-link-provisioning` while still delivering the
  mock's user-facing "pick your language" experience.
- **Listener count sampling reuses `006-translator-broadcast`'s existing heartbeat, rather than
  introducing a second, parallel sampling loop.** That heartbeat already runs every 20 seconds
  while a room is actively broadcasting and already queries the real-time audio transport's
  participant list to compute a listener count (`006`'s research.md #5) — this feature extends
  that same call to also persist a `listener_snapshots` row, satisfying FR-009/SC-005 without
  new scheduled infrastructure (constitution Principle VI), consistent with the lazy/piggyback
  pattern already established across this project (`003`'s `ensureReadOnlyIfLapsed()`, `006`'s
  cap-check heartbeat).
- **Persistent listener identity** (FR-010, per explicit user instruction) is a
  `localStorage`-held UUID generated once per browser and reused as the audience participant's
  real-time-transport identity on every connect — mirroring `006-translator-broadcast`'s
  `translator-<eventId>-<languageCode>` stable-identity approach, adapted for a
  listener-generated (not server-derived) identity since audience members are anonymous.
- No new `users`, `translators`-style account, or session-token concept is introduced for
  audience members — they remain fully anonymous and un-authenticated, per constitution
  Principle II; the `localStorage` UUID is a client-side convenience for connection stability,
  not an identity or credential the server issues, verifies, or trusts for authorization.
