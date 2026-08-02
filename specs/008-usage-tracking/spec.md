# Feature Specification: Usage Tracking & Plan Enforcement

**Feature Branch**: `008-usage-tracking`

**Created**: 2026-08-01

**Status**: Draft

**Input**: User description: "Usage Tracking & Plan Enforcement (M8 from specs/PROJECT-ROADMAP.md): cross-cutting with M4/M6, called out separately because it's revenue-critical. Scope per the roadmap: a central usage_ledger write path (single source of truth, not per-module ad hoc writes); monthly rollup by billing_period for the usage dashboard (M3) and Super Admin oversight (M2); hard-stop vs. overage enforcement at the usage_ledger/subscriptions boundary. The overage policy (hard-stop vs. per-minute billed overage) is an open decision per SPEC §14 item 2 and must be flagged, not silently resolved. This spec documents an audit finding: by design, 002/004/006 already centralized usage_ledger writes in a single function, and 001/003 already implemented the monthly rollup — this feature formalizes and verifies that closure rather than building new capability from scratch."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every translated minute is recorded exactly once, from exactly one place (Priority: P1)

As the platform, I want every minute of translation to be written to the usage ledger through a
single, well-defined code path, so revenue-critical usage data can never drift out of sync
because two different features tried to record it differently.

**Why this priority**: This is the foundational integrity guarantee everything else in this
feature (and `M2`/`M3`'s dashboards) depends on — a second, divergent write path would be a
silent data-correctness bug with direct revenue impact.

**Independent Test**: Can be fully tested by tracing every code path that writes to
`usage_ledger` across the whole codebase and confirming there is exactly one, and that it fires
whenever (and only whenever) a broadcast session finalizes with translated minutes.

**Acceptance Scenarios**:

1. **Given** the full codebase, **When** every write to `usage_ledger` is enumerated, **Then**
   exactly one function is responsible for it (broadcast session finalization), not one per
   consuming feature.
2. **Given** a broadcast session that ends with zero translated seconds (e.g. started and
   immediately ended), **When** it finalizes, **Then** no zero-minute `usage_ledger` row is
   written (no meaningless noise in the ledger).
3. **Given** a broadcast session finalized either by the translator (End) or by the system
   (auto-stop at the cap), **When** either path completes, **Then** both write through the
   exact same recording logic, not two parallel implementations.

---

### User Story 2 - Monthly usage rolls up consistently everywhere it's shown (Priority: P1)

As a Tenant Admin or Super Admin, I want the "minutes used this month" figure to mean the same
thing everywhere I see it, so I can trust the dashboard and the platform oversight view equally.

**Why this priority**: Two features (`001-org-management`, `003-tenant-onboarding`) each show a
usage-vs-limit figure; if they computed it differently, the numbers would visibly disagree
across roles, undermining trust in both.

**Independent Test**: Can be fully tested by comparing an organization's "minutes used" figure
as shown in its own Tenant Admin dashboard against the same organization's figure in the Super
Admin organization list/detail view, for the same billing period, and confirming they match.

**Acceptance Scenarios**:

1. **Given** an organization with recorded usage in the current billing period, **When** its
   minutes-used figure is viewed from the Tenant Admin dashboard and separately from the Super
   Admin oversight view, **Then** both show the same number.
2. **Given** a billing period boundary (e.g. month rollover), **When** usage is queried on
   either side of the boundary, **Then** each period's minutes are attributed to the correct
   `billing_period`, never split or double-counted.

---

### User Story 3 - The monthly cap is enforced the same way everywhere translation could start or continue (Priority: P1)

As the platform, I want the plan's monthly minute cap enforced consistently at both the moment
a broadcast tries to start and while one is already running, so revenue protection cannot be
bypassed by starting a session just under the cap and continuing indefinitely.

**Why this priority**: Directly implements constitution Principle III; a gap between "checked
at start" and "checked while running" would be a straightforward revenue leak.

**Independent Test**: Can be fully tested by attempting to start a broadcast on an organization
already at its cap (rejected) and by running a broadcast that crosses the cap mid-session
(force-stopped), confirming both paths use the same underlying limit figures.

**Acceptance Scenarios**:

1. **Given** an organization already at or above its monthly minute cap, **When** a translator
   attempts to start a new broadcast, **Then** the attempt is rejected before any session is
   created.
2. **Given** an organization broadcasting under its cap, **When** accrued usage plus the
   in-progress session's elapsed time crosses the cap, **Then** the session is stopped
   server-side without waiting for the translator to end it manually.
3. **Given** both enforcement points, **When** their limit figures are compared, **Then** both
   are sourced from the exact same plan-limits definition, not two separately-maintained copies.

---

### Edge Cases

- What happens if `usage_ledger` somehow accumulates a negative or nonsensical minutes value
  (e.g. a clock skew bug)? Downstream rollups MUST NOT silently produce a negative "minutes
  used" figure — this is flagged here as a data-integrity expectation on the single write path
  (User Story 1), not a new validation feature being introduced.
- What happens when an organization's plan changes mid-billing-period (`001-org-management`)?
  Already-recorded `usage_ledger` rows keep their original `billing_period` and are not
  retroactively re-attributed; the *limit* they're compared against uses the organization's
  current plan at query time (matching `001`'s existing "changes take effect immediately,
  without altering history" behavior).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: There MUST be exactly one code path in the system that writes to `usage_ledger`.
- **FR-002**: That single write path MUST fire on broadcast session finalization (translator-
  initiated End or system-initiated auto-stop), and only then.
- **FR-003**: A finalized session with zero translated minutes MUST NOT produce a `usage_ledger`
  row.
- **FR-004**: Every feature displaying "minutes used this month" MUST compute it via the same
  billing-period rollup logic (same `billing_period` format, same aggregation), not a per-
  feature reimplementation.
- **FR-005**: The monthly minute cap MUST be enforced both when a broadcast attempts to start
  and continuously while one is running, using the same plan-limits source of truth in both
  places.
- **FR-006**: The overage policy (what happens at the cap) MUST be hard-stop only for V1 — no
  per-minute billed overage is implemented — per the explicit assumption below, since
  SPECIFICATION.md §14 item 2 leaves this genuinely open at the business level.

### Key Entities

- **Usage Ledger**: Already defined (`002-platform-foundation-auth`). This feature does not
  change its shape; it documents and verifies that `006-translator-broadcast`'s
  `finalizeSession()` is its sole writer.
- **Subscription / Plan Limits**: Already defined; this feature verifies that
  `001-org-management`'s Super Admin view, `003-tenant-onboarding`'s dashboard, and
  `006-translator-broadcast`'s cap enforcement all read the same limits definition
  (`api/src/lib/planLimits.ts`, extracted during `006`'s implementation).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of `usage_ledger` rows in the system can be traced to the single
  session-finalization write path — zero rows from any other origin.
- **SC-002**: An organization's minutes-used figure matches exactly between the Tenant Admin
  dashboard and the Super Admin oversight view, for 100% of organizations checked.
- **SC-003**: 100% of broadcast-start attempts on an at-or-over-cap organization are rejected
  before a session row is created.
- **SC-004**: 100% of in-progress broadcasts that cross the cap are stopped server-side within
  one heartbeat interval (unchanged from `006`'s existing guarantee — verified here as a
  cross-cutting property, not a new mechanism).

## Assumptions

- **This is an audit-and-formalize feature, not new-capability construction.** Tracing the
  codebase shows `002` (schema), `004` (event/room creation), and `006` (broadcast lifecycle)
  already centralized every `usage_ledger` write into `006-translator-broadcast`'s
  `finalizeSession()` function, and `001`/`003` already share the same billing-period rollup
  approach. This feature's job is to verify that closure explicitly (User Stories 1-3), update
  the roadmap/schema docs to reflect it, and resolve the one remaining open question
  (overage policy) as a documented decision — not to add new endpoints or UI.
- **Overage policy is resolved as hard-stop only, for V1.** SPECIFICATION.md §14 item 2 frames
  this as a genuine business decision ("hard stop is simpler; overage billing generates more
  revenue") that this project cannot resolve unilaterally — no stakeholder sign-off process
  exists to consult. Hard-stop is what `006-translator-broadcast` already implements, and it is
  the simpler, revenue-safe default (never bills a customer for overage they didn't
  explicitly agree to) consistent with constitution Principle VI's lean-defaults posture. Per-
  minute billed overage remains a legitimate future decision — explicitly not built, not
  silently foreclosed — and would be `M9 — Billing & Subscription`'s concern if adopted later,
  since it requires payment/invoicing capability this project doesn't have yet.
- No new schema, endpoints, or UI are introduced by this feature. Any gap found during the
  User Story 1-3 verification pass would be fixed as part of this feature, but the audit
  (performed ahead of writing this spec) found no gap — see `research.md`.
