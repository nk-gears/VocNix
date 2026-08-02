# Feature Specification: Tenant Onboarding & Organization Settings

**Feature Branch**: `003-tenant-onboarding`

**Created**: 2026-07-30

**Status**: Draft

**Input**: User description: "Tenant Onboarding & Organization Settings (M3 from specs/PROJECT-ROADMAP.md): the Tenant Admin side of organization management, distinct from 001-org-management's Super Admin oversight. Scope per the roadmap: sign-up flow that creates an organization + Tenant Admin account and starts a 3-day trial with no credit card required (SPEC.md §6); own-organization settings (name, contact, logo, with custom branding gated to Pro+ per §8); trial-to-read-only lockout behavior when the trial ends without a paid plan; a Tenant Admin usage dashboard showing minutes used vs. plan limit and active events vs. plan limit, with a 90%-usage warning banner (§8). Note the open question flagged in the roadmap: trial credit-card requirement timing (upfront vs. after trial) is an unresolved decision per SPEC.md §14.4 and the constitution's Open Product Decisions section — do not silently assume an answer, flag it explicitly in the spec."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tenant Admin monitors usage against plan limits (Priority: P1)

As a Tenant Admin, I want to see how many translation minutes and active events my
organization has used against its plan limits, so I can avoid an unexpected service
interruption and know when it's time to upgrade.

**Why this priority**: This is the everyday, recurring view a Tenant Admin returns to — it is
the primary way plan-limit awareness (constitution Principle III) is surfaced to the customer,
and it's the entry point that motivates the plan-upgrade decisions M9 (Billing) will act on.

**Independent Test**: Can be fully tested by logging in as a Tenant Admin with existing usage
data and confirming the dashboard shows accurate minutes-used-vs-limit (with a visual progress
indicator), active-events-vs-limit, and a history of past events with minutes consumed per
event — scoped to that organization only.

**Acceptance Scenarios**:

1. **Given** a Tenant Admin whose organization has used 68 of 120 monthly minutes, **When**
   they open their dashboard, **Then** they see "68 / 120 min" with a progress bar reflecting
   roughly 57% usage.
2. **Given** an organization with 1 active event out of a 1-event plan limit, **When** the
   Tenant Admin views the dashboard, **Then** they see "1 / 1" active events clearly displayed.
3. **Given** an organization that has used 90% or more of its monthly minute limit, **When**
   the Tenant Admin views the dashboard, **Then** a visible warning banner appears stating they
   are near their monthly limit.
4. **Given** an organization with past events, **When** the dashboard loads, **Then** it shows
   each past event with the minutes it consumed; an organization with no past events sees an
   explicit empty state instead of a blank section or error.

---

### User Story 2 - Trial ends without a paid plan, account goes read-only (Priority: P1)

As a Tenant Admin whose 3-day trial has ended without subscribing to a paid plan, I want my
existing data to remain visible but new event creation blocked, so the platform's business
model is protected while I still have a fair path to see the value I'd be paying for and to
upgrade.

**Why this priority**: This is the platform's core trial-monetization mechanism
(SPECIFICATION.md §6) and is server-enforced per constitution Principle III — without it, the
trial has no teeth and every account effectively becomes free.

**Independent Test**: Can be fully tested by advancing a trial organization past its
`trial_ends_at` date without a subscription and confirming (a) its status becomes read-only,
(b) attempting to create a new event is rejected with a clear message, and (c) existing
dashboard data, event history, and organization settings remain viewable.

**Acceptance Scenarios**:

1. **Given** an organization in Trial status whose trial end date has passed with no active
   paid subscription, **When** any part of the system checks its status, **Then** the
   organization is treated as `read_only`.
2. **Given** a read-only organization, **When** its Tenant Admin attempts to create a new
   event, **Then** the action is rejected with a message explaining the trial has ended and
   directing them to upgrade.
3. **Given** a read-only organization, **When** its Tenant Admin views their dashboard, past
   events, or organization settings, **Then** all of that existing data remains fully visible
   (read-only applies to creation, not to viewing).
4. **Given** a read-only organization whose Super Admin-driven trial extension (per
   `001-org-management`) sets a new future `trial_ends_at`, **When** the extension takes
   effect, **Then** the organization returns to Trial status and event creation is restored.

---

### User Story 3 - Tenant Admin edits their own organization's profile (Priority: P2)

As a Tenant Admin, I want to update my organization's name and contact information, so the
platform reflects accurate details for billing, support, and any audience-facing pages.

**Why this priority**: Necessary self-service capability but lower-frequency than usage
monitoring or the trial lockout's revenue protection, so it is sequenced after Stories 1–2.

**Independent Test**: Can be fully tested by editing an organization's name and contact email
and confirming the change is saved and reflected immediately, scoped only to that Tenant
Admin's own organization.

**Acceptance Scenarios**:

1. **Given** a Tenant Admin on their organization settings page, **When** they update the
   organization name and save, **Then** the new name is persisted and reflected everywhere it's
   displayed (dashboard, event pages).
2. **Given** a Tenant Admin, **When** they attempt to view or edit another organization's
   settings (e.g. by guessing an identifier), **Then** access is denied.
3. **Given** a read-only (lapsed trial) organization, **When** its Tenant Admin edits their own
   contact information, **Then** the edit succeeds — read-only blocks new event/broadcast
   creation, not administrative self-service edits.

---

### User Story 4 - Pro/Enterprise Tenant Admin sets a custom organization logo (Priority: P3)

As a Tenant Admin on a Pro or Enterprise plan, I want to upload a custom logo for my
organization, so translator and audience-facing pages reflect my organization's branding.

**Why this priority**: A paid-plan differentiator (SPECIFICATION.md §8: "Custom organization
logo on pages" listed under the Pro plan) rather than a core onboarding/oversight capability,
so it is the lowest priority in this feature.

**Independent Test**: Can be fully tested by uploading a logo as a Pro-plan Tenant Admin and
confirming it's saved and displayed; separately, by confirming a Basic or Trial-plan Tenant
Admin sees an upgrade prompt instead of an upload control.

**Acceptance Scenarios**:

1. **Given** a Tenant Admin on the Pro or Enterprise plan, **When** they upload a logo image,
   **Then** it is saved as their organization's logo and used on pages that display branding.
2. **Given** a Tenant Admin on the Basic plan or still in Trial, **When** they visit the logo
   setting, **Then** they see an upgrade prompt instead of an active upload control.
3. **Given** an organization's plan is manually downgraded below Pro (e.g. by a Super Admin per
   `001-org-management`), **When** the downgrade takes effect, **Then** any previously-set logo
   is preserved (not deleted) but the upload control becomes locked again, consistent with
   Edge Case handling in `001-org-management` (limit reductions don't destroy existing state).

---

### Edge Cases

- What happens when usage is recalculated and crosses the 90% threshold while a Tenant Admin
  already has the dashboard open? The warning banner MUST reflect current usage on next load/
  refresh; real-time push update is not required for this feature.
- What happens when a Tenant Admin attempts to upload a logo file that isn't a valid image or
  exceeds a reasonable size limit? The upload MUST be rejected with a clear error, not silently
  accepted or silently truncated.
- What happens if an organization's status is `suspended` (a Super Admin action from
  `001-org-management`) rather than `read_only` (a lapsed trial)? Both MUST block new event
  creation, but the message shown to the Tenant Admin MUST be distinguishable (suspended vs.
  trial-ended) so they know whether "upgrade" or "contact support" is the right next step.
- What happens when two browser tabs save conflicting organization settings changes at nearly
  the same time? The later write MUST be applied on top of current state (last-write-wins per
  field), consistent with the concurrency handling in `001-org-management`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST show the Tenant Admin their organization's translation minutes
  used vs. monthly plan limit, as a visual progress indicator.
- **FR-002**: The system MUST show the Tenant Admin their organization's active events count
  vs. plan limit.
- **FR-003**: The system MUST display a clearly visible warning when usage reaches 90% or more
  of the monthly minute limit.
- **FR-004**: The system MUST show a history of the organization's past events with minutes
  consumed per event, with an explicit empty state when no history exists.
- **FR-005**: The system MUST treat an organization as read-only once its trial end date has
  passed without an active paid subscription, blocking new event/broadcast creation while
  preserving read access to all existing data (dashboard, settings, event history).
- **FR-006**: The system MUST reject new-event-creation attempts from a read-only organization
  with a message that explains the trial has ended and directs the Tenant Admin toward
  upgrading.
- **FR-007**: The system MUST allow a Tenant Admin to view and edit their own organization's
  name and contact information, scoped exclusively to their own organization.
- **FR-008**: The system MUST restrict custom organization logo upload/change to organizations
  on the Pro or Enterprise plan; Basic and Trial organizations MUST see an upgrade prompt in
  place of an active upload control.
- **FR-009**: Organization settings edits and logo changes MUST NOT be reachable for any
  organization other than the acting Tenant Admin's own (tenant isolation, constitution
  Principle IV).
- **FR-010**: Read-only status (trial lockout) MUST be distinguishable, in the message shown to
  the Tenant Admin, from a Super Admin-driven Suspended status (`001-org-management`), even
  though both block new event creation.
- **FR-011**: A previously-set organization logo MUST be preserved (not deleted) if the
  organization's plan is later reduced below Pro; only the ability to change it becomes locked.

### Key Entities

- **Organization**: Already defined by `002-platform-foundation-auth`'s schema
  (`organizations` table). This feature reads/updates `name`, contact fields, `logo_url`, and
  derives read-only behavior from `status`/`trial_ends_at`, without introducing a new entity.
- **Usage Ledger**: Already defined by `002-platform-foundation-auth`. This feature is a
  read-only consumer, rolling it up by current billing period for the dashboard (same rollup
  approach as `001-org-management`'s organization list).
- **Event**: Already defined by `002-platform-foundation-auth`. This feature reads past events
  and their per-event minutes (via Usage Ledger) for the history view; event *creation* itself
  belongs to M4 (Event Management) — this feature only defines the block/allow gate based on
  organization status, not the event-creation flow itself.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Tenant Admin can determine whether they're within their plan limits within 5
  seconds of opening their dashboard.
- **SC-002**: 100% of organizations past their trial end date with no active paid subscription
  are read-only (cannot create new events) within one normal page load/request of that date
  passing.
- **SC-003**: 0 instances of a Tenant Admin successfully viewing or editing another
  organization's settings, logo, or usage data.
- **SC-004**: 100% of organizations with usage at or above 90% of their monthly minute limit
  show the warning banner on their next dashboard view.
- **SC-005**: A Basic-plan or Trial Tenant Admin cannot successfully upload a custom logo in
  100% of attempts; a Pro/Enterprise Tenant Admin succeeds in 100% of valid-file attempts.

## Assumptions

- **Signup itself is already implemented.** `002-platform-foundation-auth` already delivers
  "create an organization + Tenant Admin account, start a 3-day trial, no card required" (its
  own FR-001, User Story 1). This feature does not rebuild signup; it covers the remaining M3
  scope: usage dashboard, trial-lockout enforcement, and organization settings/branding.
- **This feature does not collect payment details at all.** Credit card / payment collection
  and the plan upgrade/downgrade flow are explicitly `M9 — Billing & Subscription`'s scope, not
  this feature's. This resolves the letter, but not the substance, of the open question the
  user input flagged (SPECIFICATION.md §14 item 4: whether a card is required upfront or only
  after the trial ends) — **that decision remains genuinely unresolved and is called out here,
  per the constitution's Open Product Decisions section, rather than silently assumed.** It is
  explicitly deferred to M9's spec, since this feature's read-only-lockout behavior (FR-005)
  triggers purely off `trial_ends_at` and subscription status and is correct under either
  answer to the card-timing question.
- Organization contact information is assumed to be a single admin contact email plus an
  optional phone/contact name field, matching the "admin contact email" already shown in
  `001-org-management`'s Super Admin detail view — no separate multi-contact address book is
  assumed for V1.
- Logo upload is assumed to accept standard web image formats (PNG/JPEG/SVG) with a reasonable
  file size cap (e.g. a few MB); exact limits are an implementation detail for `/speckit-plan`,
  not a product decision requiring clarification.
- "Read-only" is treated as the same status value already defined in `docs/DB-SCHEMA.md`
  (`organizations.status = 'read_only'`) and used by `001-org-management`'s Extend Trial
  behavior — this feature is the other side of that same state machine (entering read-only
  automatically, rather than a Super Admin manually restoring it).
