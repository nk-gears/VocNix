# Feature Specification: Billing & Subscription

**Feature Branch**: `009-billing-subscription`

**Created**: 2026-08-01

**Status**: Draft

**Input**: User description: "Billing & Subscription (M9 from specs/PROJECT-ROADMAP.md), redesigned per explicit user instruction around an offline voucher/redeem-code model instead of an online payment gateway: in some countries online payment may not be possible, so provide an offline option to redeem a voucher code instead of payment. The code is sent to the customer via email (outside this system) and redeeming it is assumed to mean they already paid offline. The redeem code lookup in the database must carry all the details (amount, duration, plan, etc.) and each code is unique and single-use. Scope adapted from the roadmap's original M9 bullets (view plan/renewal, invoice history, cancel, Super Admin revenue summary) to this voucher model."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tenant Admin redeems a voucher code to activate or extend their plan (Priority: P1)

As a Tenant Admin, I want to enter a voucher code I received (by email, arranged outside this
system) to activate or extend my organization's paid plan, so I can pay offline in regions
where online payment isn't practical and still get full platform access.

**Why this priority**: This is the entire mechanism by which any organization in this model
ever becomes (or stays) a paying customer — without it, nothing else in this feature has
meaning.

**Independent Test**: Can be fully tested by redeeming a valid, unused code and confirming the
organization's plan, minute/event/language limits, and renewal date update immediately to match
that code's plan and duration, and that the same code cannot be redeemed again.

**Acceptance Scenarios**:

1. **Given** a valid, unused voucher code for the Pro plan with a 1-month duration, **When** a
   Tenant Admin redeems it, **Then** their organization's plan becomes Pro, its limits update
   immediately, and its renewal date becomes one month from now.
2. **Given** a code that has already been redeemed (by any organization), **When** someone
   attempts to redeem it again, **Then** it is rejected with a clear "already used" message.
3. **Given** an invalid/unrecognized code, **When** it is submitted, **Then** it is rejected
   with a clear "not a valid code" message, distinguishable from "already used."
4. **Given** an organization currently in Trial or Read-only status, **When** its Tenant Admin
   redeems a valid code, **Then** the organization becomes Active on the redeemed plan,
   restoring full functionality if it had been locked out.
5. **Given** an organization already on an active paid plan, **When** its Tenant Admin redeems
   another valid code, **Then** the new code's plan and duration take effect (extending or
   changing the plan), and the previous period's remaining time is not separately preserved —
   the new redemption simply sets a new plan/renewal date (see Edge Cases for the reasoning).

---

### User Story 2 - Tenant Admin views their current plan and billing history (Priority: P1)

As a Tenant Admin, I want to see my current plan, its renewal date, and a history of past
voucher redemptions, so I know exactly what I've paid for and when I'll need to redeem another
code.

**Why this priority**: Necessary visibility companion to Story 1 — a Tenant Admin who redeems a
code needs to see the result and later confirm what's on file.

**Independent Test**: Can be fully tested by viewing the billing page after one or more
redemptions and confirming the current plan, renewal date, and a chronological list of past
redemptions (with plan, amount, and date) are all shown accurately.

**Acceptance Scenarios**:

1. **Given** an organization with a redeemed voucher on file, **When** the Tenant Admin opens
   the billing page, **Then** they see the current plan, renewal date, and that redemption
   listed in their history with its plan, amount, and date.
2. **Given** an organization with no redemptions yet (still in Trial), **When** the Tenant Admin
   opens the billing page, **Then** they see an explicit empty history state and a place to
   enter a code, not an error.

---

### User Story 3 - Tenant Admin declines to continue past the current paid period (Priority: P2)

As a Tenant Admin, I want to indicate that I don't plan to redeem another code before my
current plan period ends, so my organization gracefully returns to a locked (read-only) state
at the right time instead of me being surprised by it.

**Why this priority**: Mirrors the "Cancel subscription (remains active until period end)"
capability from the original roadmap bullet, adapted to a model with no recurring auto-charge to
actually cancel — it's a signal/expectation-setting action, not a billing operation.

**Independent Test**: Can be fully tested by marking an active plan as "won't renew," confirming
full access continues until the current period's end date, and confirming the organization
becomes read-only exactly at that date if no new code was redeemed in the meantime.

**Acceptance Scenarios**:

1. **Given** an organization on an active paid plan, **When** its Tenant Admin marks it as
   "won't renew," **Then** the organization keeps full functionality for the remainder of the
   current period.
2. **Given** an organization marked "won't renew" whose period end has passed with no new code
   redeemed, **When** that date passes, **Then** the organization becomes read-only, the same
   way a lapsed trial does.
3. **Given** an organization marked "won't renew," **When** its Tenant Admin redeems a new valid
   code before the period ends, **Then** the "won't renew" marker is cleared and the new code's
   period applies normally.

---

### User Story 4 - Super Admin generates voucher codes and sees a revenue summary (Priority: P2)

As the Super Admin, I want to generate voucher codes for a specific plan, duration, and amount
(to hand off for offline sale/distribution via email), and see a summary of revenue recognized
through redemptions, so I can run the business side of the platform without an online payment
processor.

**Why this priority**: The supply side of Story 1 — codes have to come from somewhere — and the
revenue-visibility capability the original roadmap called out for the Super Admin. Sequenced
after the Tenant Admin-facing stories since those are this feature's primary value.

**Independent Test**: Can be fully tested by generating a code with a specific plan/duration/
amount, confirming it's unique and unused, then (after a Tenant Admin redeems it, per Story 1)
confirming the Super Admin's revenue summary reflects that amount.

**Acceptance Scenarios**:

1. **Given** the Super Admin on the code-generation screen, **When** they specify a plan,
   duration, and amount and generate a code, **Then** a unique, unused code is created and
   shown for them to send to the customer themselves (see Assumptions — no automated email).
2. **Given** several codes have been redeemed across different organizations, **When** the
   Super Admin views the revenue summary, **Then** it shows total recognized revenue and a
   breakdown consistent with the redeemed codes' amounts and plans.
3. **Given** a code that was generated but never redeemed, **When** the revenue summary is
   computed, **Then** that code's amount is not counted (revenue is recognized on redemption,
   not generation).

---

### Edge Cases

- What happens when a Tenant Admin redeems a second code while an earlier redemption's period
  hasn't ended yet? Per Acceptance Scenario 1.5, the new code's plan/duration simply replaces
  the current period going forward (no stacking/summing of durations) — this is the simplest,
  least-surprising behavior absent a specific stacking requirement, and is documented as an
  explicit assumption below rather than silently picked without comment.
- What happens if two Tenant Admins (or two tabs) attempt to redeem the same code at nearly the
  same instant? Exactly one redemption MUST succeed; the other MUST see the "already used"
  rejection — the code's single-use guarantee MUST hold under concurrent attempts, not just
  sequential ones.
- What happens when a voucher code is redeemed by an organization that is Suspended (Super Admin
  action, `001-org-management`)? Redemption MUST be rejected — a suspended organization's block
  is a policy action distinct from billing status, and redeeming a code MUST NOT be usable to
  bypass a suspension.
- What happens when the Super Admin generates a code for the Enterprise plan, which has no
  numeric minute/event/language limit? The code still carries a concrete `amount` and
  `duration`, since those are independent of which plan's limits apply.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow a Super Admin to generate a voucher code specifying a plan,
  a duration, and an amount.
- **FR-002**: Every voucher code MUST be unique and usable exactly once.
- **FR-003**: The system MUST allow a Tenant Admin to redeem a voucher code, which MUST update
  their organization's plan/limits immediately and set a renewal date based on the code's
  duration from the moment of redemption.
- **FR-004**: Redeeming an already-used code MUST be rejected with a message distinguishable
  from redeeming an unrecognized code.
- **FR-005**: Redemption MUST be rejected for a Suspended organization.
- **FR-006**: Redeeming a code MUST restore full functionality for an organization currently in
  Trial or Read-only status (consistent with `001-org-management`'s existing trial-extension
  behavior, extended here to a real paid activation).
- **FR-007**: The system MUST record every redemption (which code, which organization, plan,
  amount, date) as the organization's invoice/billing history, viewable by its Tenant Admin.
- **FR-008**: The system MUST allow a Tenant Admin to view their current plan and renewal date.
- **FR-009**: The system MUST allow a Tenant Admin to mark their organization as not intending
  to renew, without immediately affecting their access; an organization so marked MUST become
  read-only once its current period ends without a new redemption, and MUST have the marker
  cleared automatically by any subsequent successful redemption.
- **FR-010**: The system MUST allow a Super Admin to view a revenue summary reflecting the
  amounts of redeemed (not merely generated) voucher codes.
- **FR-011**: A code's single-use guarantee MUST hold under concurrent redemption attempts —
  exactly one succeeds.
- **FR-012**: All Tenant Admin-facing billing data (current plan, history, redemption) MUST be
  scoped exclusively to the acting Tenant Admin's own organization.

### Key Entities

- **Redeem Code**: NEW entity. `code` (unique), `plan`, `duration` (e.g. days/months), `amount`,
  `status` (`unused`/`redeemed`), `redeemed_by_organization_id` (nullable), `redeemed_at`
  (nullable), `created_at`, `created_by` (the issuing Super Admin).
- **Organization**: Already defined. This feature adds a "won't renew" marker (Story 3) and
  reads/writes `plan`/`status` on redemption, consistent with how `001-org-management`'s manual
  plan change already works.
- **Subscription**: Already defined (`002-platform-foundation-auth`). A redemption creates a new
  row here (mirroring `001-org-management`'s `changePlan`), with `change_source` extended to
  include a value representing "customer-redeemed voucher," distinct from
  `self_service`/`super_admin_manual`.
- **Invoice**: Already defined. A redemption creates one row here — `amount` from the code,
  `status = 'paid'` (assumed paid offline, per this feature's entire premise), no payment
  processor reference.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Tenant Admin can redeem a valid code and see their updated plan/limits within 5
  seconds.
- **SC-002**: 100% of already-redeemed or invalid codes are rejected, with 0 instances of a
  single code being successfully redeemed twice, including under concurrent attempts.
- **SC-003**: 100% of successful redemptions produce exactly one invoice record and one
  updated renewal date.
- **SC-004**: An organization marked "won't renew" becomes read-only within one normal
  page-load/request of its period end passing, matching the existing lazy-check pattern's
  timing guarantee.
- **SC-005**: The Super Admin's revenue summary total equals the sum of all redeemed (not
  generated) codes' amounts, verified against the underlying data.

## Assumptions

- **This feature replaces online payment entirely for V1** — there is no credit card
  collection, no payment gateway integration, and no automated recurring billing anywhere in
  this system. This directly and finally resolves `003-tenant-onboarding`'s previously-deferred
  "trial credit card requirement timing" open question (constitution Open Product Decisions #3):
  the question is moot under this model, since no card is ever collected on-platform at all —
  flagged here as the resolution, not silently assumed.
- **Voucher delivery (email) is entirely outside this system**, exactly as
  `005-link-provisioning`'s translator invite already established for this project: a generated
  code is displayed to the Super Admin to copy/send themselves, through whatever channel they
  choose. No transactional email integration is introduced.
- **Redeeming a new code does not stack with remaining time on the current period** — it simply
  sets a new plan and a new renewal date computed from the moment of redemption (Edge Cases).
  If prorating/stacking is desired later, that is a distinct future decision, not silently
  built here.
- **Invoices are data records, not downloadable PDF files.** The reviewed mock shows a
  "Download" action per invoice; this feature exposes the same data (amount, date, status,
  plan) for display, but generating an actual PDF document is out of scope — no PDF-rendering
  capability is introduced without being a deliberate, separate decision.
- **Revenue summary is computed directly from redeemed codes' amounts**, not a general-purpose
  accounting/ledger system — it answers "how much recognized revenue has this platform seen,"
  not tax/refund/accounting-grade reporting.
- Voucher `duration` is assumed expressed in whole days for storage simplicity (e.g. a
  "1-month" code stores `duration_days = 30`), avoiding calendar-month-boundary ambiguity.
