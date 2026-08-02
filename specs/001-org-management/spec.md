# Feature Specification: Organization Management for Admin Role

**Feature Branch**: `001-org-management`

**Created**: 2026-07-22

**Status**: Draft

**Input**: User description: "Create specification for Organization Management for Admin Role"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - View all organizations at a glance (Priority: P1)

As the Super Admin (platform owner), I want to see a list of every organization
on the platform with its plan, status, and usage, so I can monitor platform
health and quickly find an organization that needs attention.

**Why this priority**: This is the entry point to every other action in this
feature. Without a working organization list, no other admin action (suspend,
change plan, extend trial) is reachable. It is also the platform's core
oversight capability described in SPECIFICATION.md §7.1/§8.

**Independent Test**: Can be fully tested by logging in as Super Admin,
opening the Organizations list, and confirming every organization appears
with correct plan, status, and current usage (minutes used, active events)
without performing any mutating action.

**Acceptance Scenarios**:

1. **Given** the Super Admin is logged in, **When** they open the
   Organizations list, **Then** they see every organization on the platform
   with name, plan (Basic/Pro/Enterprise), status (Trial/Active/Suspended/
   Read-only/Cancelled), minutes used vs. plan limit, and active events vs.
   plan limit.
2. **Given** the organization list is showing many organizations, **When**
   the Super Admin types a search term (organization name), **Then** the
   list filters to matching organizations only.
3. **Given** the organization list, **When** the Super Admin applies a status
   or plan filter, **Then** only organizations matching that filter are shown.

---

### User Story 2 - Inspect a single organization's detail (Priority: P1)

As the Super Admin, I want to open a specific organization's detail view to
see its full usage history, billing status, and contact information, so I
can make an informed decision before taking any administrative action on it
(e.g. a support request or a billing dispute).

**Why this priority**: Every mutating action in this feature (suspend,
change plan, extend trial, impersonate) is performed from this detail view;
it must exist and be accurate before those actions can be trusted.

**Independent Test**: Can be fully tested by selecting an organization from
the list and confirming the detail view shows the correct current plan,
usage-vs-limit figures, event history, and organization info (admin contact,
signup date, segment, billing status) for that specific organization only.

**Acceptance Scenarios**:

1. **Given** the Super Admin selects an organization from the list, **When**
   the detail view loads, **Then** it shows that organization's current plan,
   renewal date, minutes used vs. monthly limit, active events vs. plan
   limit, and a history of past events with minutes consumed per event.
2. **Given** the detail view is open, **When** the Super Admin views the
   organization info panel, **Then** it shows the admin contact email,
   signup date, customer segment, current billing status, and open support
   ticket count.
3. **Given** an organization has no event history yet, **When** its detail
   view loads, **Then** the event history section shows an explicit
   empty state rather than an error or blank table.

---

### User Story 3 - Suspend or reactivate an organization (Priority: P1)

As the Super Admin, I want to suspend an organization (e.g. for
non-payment, abuse, or policy violation) and reactivate it later, so I can
enforce platform policy without needing engineering involvement.

**Why this priority**: This is the platform's primary policy-enforcement
lever (SPECIFICATION.md §7.1: "Can suspend, reactivate... any organization").
It is a P1 because it's core Super Admin responsibility, but depends on
Story 2's detail view existing as its entry point.

**Independent Test**: Can be fully tested by suspending an active
organization and confirming (a) its status changes to Suspended in both the
list and detail views, and (b) that organization's translators can no longer
start a new broadcast session; then reactivating it and confirming normal
function returns.

**Acceptance Scenarios**:

1. **Given** an organization with Active status, **When** the Super Admin
   selects "Suspend Organization" and confirms, **Then** the organization's
   status becomes Suspended, its Tenant Admin can no longer create events or
   start new broadcast sessions, and already-live broadcast sessions for
   that organization are ended.
2. **Given** an organization with Suspended status, **When** the Super Admin
   selects "Reactivate", **Then** the organization's status returns to its
   prior state (Active, Trial, or Read-only as applicable) and normal
   function is restored.
3. **Given** the Super Admin initiates a suspend action, **When** the
   confirmation step is shown, **Then** it explicitly warns that in-progress
   broadcasts for that organization will be ended, before the action is
   confirmed.

---

### User Story 4 - Change an organization's plan or extend its trial (Priority: P2)

As the Super Admin, I want to manually change an organization's subscription
plan or extend its trial period, so I can handle support cases, sales
exceptions, and pilot/beta agreements that fall outside normal self-service
billing.

**Why this priority**: Important for supporting sales and pilot workflows
(SPECIFICATION.md §7.1, §12 Phase 1 Private Beta) but less frequently used
day-to-day than viewing/suspending organizations, so it is sequenced after
Stories 1-3.

**Independent Test**: Can be fully tested by changing an organization's plan
from Basic to Pro and confirming its minute/event/language limits update
immediately to the new plan's values; separately, by extending a trial and
confirming the new `trial_ends_at` date is reflected in the organization's
status.

**Acceptance Scenarios**:

1. **Given** an organization on the Basic plan, **When** the Super Admin
   selects "Change Plan" and picks Pro, **Then** the organization's plan
   limits (minutes/month, concurrent events, languages per event) update to
   the Pro plan's values immediately, and this manual change is recorded
   distinguishably from a self-service upgrade.
2. **Given** an organization in Trial status, **When** the Super Admin
   selects "Extend Trial" and provides a new end date, **Then** the
   organization's trial end date updates and the organization remains in
   Trial status (not auto-converted to read-only) until that new date.
3. **Given** an organization already past its original trial end date and in
   read-only status, **When** the Super Admin extends its trial, **Then**
   the organization's status returns to Trial and full functionality
   (event creation) is restored.

---

### User Story 5 - Impersonate a Tenant Admin for support (Priority: P3)

As the Super Admin, I want to view the platform as a specific organization's
Tenant Admin, so I can reproduce and resolve a support issue without asking
the customer for their password.

**Why this priority**: Valuable for support efficiency (SPECIFICATION.md
§8: "Ability to impersonate a Tenant Admin for support purposes") but not
required for core platform oversight/policy enforcement, so it is the lowest
priority in this feature and can ship after Stories 1-4.

**Independent Test**: Can be fully tested by starting impersonation of a
given organization's Tenant Admin, confirming the admin's own view is scoped
to exactly that organization's data, and confirming the session is
distinguishably logged as an impersonation rather than a genuine Tenant
Admin login.

**Acceptance Scenarios**:

1. **Given** the Super Admin is viewing an organization's detail page,
   **When** they select "Impersonate Tenant Admin", **Then** they are taken
   into that organization's Tenant Admin view, scoped only to that
   organization's data.
2. **Given** an impersonation session is active, **When** any action is
   taken during it, **Then** the action is recorded as performed by the
   Super Admin on behalf of that organization, distinguishable from actions
   taken by the organization's own Tenant Admin.
3. **Given** an impersonation session is active, **When** the Super Admin
   ends impersonation, **Then** they return to the Super Admin view and no
   further actions can be taken as that Tenant Admin without starting a new
   impersonation session.

---

### Edge Cases

- What happens when the Super Admin tries to suspend an organization that is
  already suspended, or reactivate one that is already active? The action
  MUST be a no-op reported clearly to the admin, not a duplicate state
  transition or error.
- What happens when a plan change would reduce a limit (e.g. Pro → Basic)
  below the organization's current usage (e.g. 3 active events, Basic allows
  only 1)? The system MUST apply the new limit going forward without forcibly
  terminating already-running events/sessions, and MUST prevent new
  event/language creation until usage falls back within the new limit.
- What happens if two Super Admins act on the same organization at nearly
  the same time (e.g. one suspends while another changes its plan)? The
  later write MUST be applied on top of the current state (last-write-wins
  per field) without corrupting the organization's status.
- How does the system handle "Extend Trial" being applied to an organization
  that is not currently in Trial or Read-only status? The action MUST be
  rejected with a clear message, since extending a trial only makes sense
  for trial-eligible states.
- What happens when impersonation is attempted on a Suspended organization?
  The system MUST allow it for support/troubleshooting purposes, but the
  impersonated view MUST still reflect the Suspended state (e.g. cannot
  create new events) exactly as the real Tenant Admin would see it.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow a Super Admin to view a list of all
  organizations on the platform, showing name, plan, status, minutes used
  vs. plan limit, and active events vs. plan limit.
- **FR-002**: The system MUST allow the Super Admin to search the
  organization list by organization name and filter it by plan and by
  status.
- **FR-003**: The system MUST allow the Super Admin to open a detail view
  for a single organization showing: current plan and renewal date, minutes
  used vs. monthly limit, active events vs. plan limit, event history
  (with minutes consumed per event), admin contact email, signup date,
  customer segment, billing status, and open support ticket count.
- **FR-004**: The system MUST allow the Super Admin to suspend an active
  organization, which MUST immediately prevent that organization's Tenant
  Admin from creating new events or starting new broadcast sessions, and
  MUST end any currently-live broadcast sessions belonging to that
  organization.
- **FR-005**: The system MUST allow the Super Admin to reactivate a
  suspended organization, restoring it to its prior non-suspended status
  (Active, Trial, or Read-only) and restoring normal function.
- **FR-006**: The system MUST allow the Super Admin to manually change an
  organization's subscription plan, and this change MUST take effect
  immediately by updating that organization's minute/event/language limits.
- **FR-007**: The system MUST record every manual plan change and every
  suspend/reactivate action with which Super Admin performed it and when,
  distinguishable from the organization's own self-service actions.
- **FR-008**: The system MUST allow the Super Admin to extend an
  organization's trial end date, only while that organization is in Trial or
  Read-only (post-trial-lockout) status; the system MUST reject this action
  for organizations in any other status.
- **FR-009**: Extending a trial for an organization currently in Read-only
  status MUST return that organization to Trial status and restore full
  functionality (e.g. event creation).
- **FR-010**: The system MUST allow the Super Admin to start an
  impersonation session that presents the Tenant Admin view scoped to a
  single chosen organization's data only.
- **FR-011**: Every action taken during an impersonation session MUST be
  attributable to the impersonating Super Admin, distinguishable from
  actions taken by the organization's genuine Tenant Admin.
- **FR-012**: The system MUST allow the Super Admin to explicitly end an
  impersonation session, after which no further action can be taken as that
  Tenant Admin without starting a new session.
- **FR-013**: All organization management actions in this feature MUST be
  restricted to users with the Super Admin role; Tenant Admins, Translators,
  and Audience users MUST NOT be able to perform or access them.
- **FR-014**: A plan change that lowers a limit below the organization's
  current usage MUST NOT forcibly terminate already-running events or
  broadcast sessions; it MUST instead block only new event/language/
  broadcast creation until usage is back within the new limit.

### Key Entities

- **Organization**: A tenant on the platform (church, conference, NGO,
  etc.). Holds current plan, status (trial/active/read-only/suspended/
  cancelled), trial end date, and denormalized usage figures used by this
  feature's list and detail views.
- **Subscription**: The billing-plan record (current and historical) for an
  organization, including plan limits (minutes/month, concurrent events,
  languages per event) in effect at a point in time; a manual Super Admin
  plan change creates/updates this record.
- **Usage Ledger**: The recorded translation-minutes consumption for an
  organization, rolled up to produce the "minutes used vs. limit" figures
  shown in the list and detail views.
- **Event**: A past or upcoming translation event belonging to an
  organization, shown in the detail view's event history with its
  per-event minutes consumed.
- **Admin Action Log**: A record of Super Admin actions taken against an
  organization (suspend, reactivate, plan change, trial extension,
  impersonation start/end) capturing who performed the action and when, so
  these are distinguishable from the organization's own self-service
  actions (FR-007, FR-011).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Super Admin can locate any specific organization on the
  platform (by name search or filter) in under 10 seconds.
- **SC-002**: A Super Admin can suspend or reactivate an organization in
  under 3 clicks/steps from the organization list.
- **SC-003**: 100% of suspend, reactivate, plan-change, trial-extension, and
  impersonation actions are attributable to a specific Super Admin and
  timestamp when reviewed afterward.
- **SC-004**: An organization's translators are unable to start a new
  broadcast within 5 seconds of that organization being suspended.
- **SC-005**: Zero cases of a non-Super-Admin role successfully performing a
  suspend, reactivate, plan-change, or impersonation action.

## Assumptions

- "Admin Role" in this feature refers to the **Super Admin** (platform
  owner) managing organizations across the whole platform, per
  SPECIFICATION.md §7.1 and the `super-admin/dashboard.html` and
  `super-admin/organization-detail.html` mocks — not the Tenant Admin
  managing their own single organization's profile (that is a separate,
  narrower feature: a Tenant Admin editing their own org's name/contact/logo).
- Organization status values are: Trial, Active, Read-only (post-trial
  lockout per §6), Suspended, Cancelled — matching `organizations.status`
  in docs/DB-SCHEMA.md.
- "Support ticket count" shown in the detail view is sourced from whatever
  external support/helpdesk system the business uses; this feature only
  displays the count and does not manage tickets itself.
- Impersonation is time-unbounded until explicitly ended by the Super Admin
  (no fixed session timeout is specified in the source material); a
  reasonable session/idle timeout MAY be added at implementation time as a
  security default, not a product requirement.
- Billing/invoice management (viewing/downloading invoices) is out of scope
  for this feature; it is covered by the existing "Billing & Subscription"
  capability (SPECIFICATION.md §8) and the adjacent "Billing & Revenue" nav
  item seen in the Super Admin mocks.
