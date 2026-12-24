# Feature Specification: Always Free Unrestricted Subscription Plan

**Feature Branch**: `001-always-free-plan`

**Created**: 2026-12-24

**Status**: Approved for Implementation

**Input**: User description: "Create a Subscription type Always Free and we can map that to any new tenant or org. The events happen in that Org has no restrictions"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Assign Always Free Plan to Any Organization (Priority: P1)

As a Super Admin, I want to select an **Always Free** subscription tier when creating a new organization or updating an existing organization's plan, so that partner, internal, or VIP organizations can run events permanently at zero cost.

**Why this priority**: Assigning the tier is the entry point for the feature.

**Independent Test**: Open the Super Admin Command Center, create a new organization with the **Always Free** plan selected (or switch an existing organization to **Always Free**), reload the page, and confirm the organization retains the **Always Free** subscription with unlimited status displayed.

**Acceptance Scenarios**:

1. **Given** a Super Admin is creating a new organization, **When** they open the Initial Subscription Plan selector, **Then** **Always Free Plan** is listed and can be selected and saved.
2. **Given** an existing organization on any plan (Free, Pro, Pro Plus, Pay-as-you-Go), **When** the Super Admin changes its plan to **Always Free Plan**, **Then** the change persists across reloads and records an activity entry.
3. **Given** an organization is assigned **Always Free**, **When** viewed in the Super Admin table or edit modal, **Then** usage displays as **Unlimited** (no "Exceeded" or "Limit Exceeded" alert, no division-by-zero progress bar).

---

### User Story 2 - Unrestricted Events & Broadcasts for Always Free Organizations (Priority: P1)

As an Organization Admin or listener belonging to an **Always Free** organization, I want to create unlimited events, broadcast without minute quota cutoffs, and accept unlimited audience listeners without hitting plan-limit errors.

**Why this priority**: Removing restrictions is the core business value of the Always Free plan.

**Independent Test**: With an organization on **Always Free** (even with high recorded usage minutes), create an event, start a translator broadcast session, and join as an audience listener — all operations succeed without limit-exceeded rejections.

**Acceptance Scenarios**:

1. **Given** an organization on **Always Free** has accumulated significant broadcast minutes, **When** an admin creates a new event, **Then** creation succeeds without a quota-exceeded rejection.
2. **Given** an organization on **Always Free**, **When** a translator starts broadcasting, **Then** the session starts with no minute-quota block.
3. **Given** an event in an **Always Free** organization has many listeners connected, **When** additional audience members join, **Then** no audience capacity cap blocks them.
4. **Given** an **Always Free** organization admin views their dashboard and Billing/Plans view, **Then** their active plan shows **Always Free Plan** with **Unlimited** quotas (and is not confused with the restricted `Free Plan`).

---

### Edge Cases

- Substring collision between `"free"` and `"always-free"` when highlighting the active plan card in the dashboard UI.
- Division by zero or `NaN%` when rendering progress bars for plans with `0` quota (representing unlimited).
- Legacy plan assignment API calls using `always-free`, `always_free`, or `plan-always-free` aliases must all resolve to the same plan.
- Existing restricted plans (`Free Plan`, `Pro Plan`, `Pro Plus Plan`, `Pay-as-you-Go Plan`) must keep their exact existing limits unchanged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide an **Always Free** subscription tier (`Always Free Plan`) priced at `0` with no expiration (`lifetime`) and no restrictions on events, concurrent rooms, monthly minutes, event duration, listeners, translators, or languages.
- **FR-002**: Super Admins MUST be able to assign **Always Free** during organization creation, organization editing, and inline plan switching.
- **FR-003**: System MUST resolve plan identifiers `plan-always-free`, `always-free`, and `always_free` consistently to the Always Free plan.
- **FR-004**: Event creation, translator broadcast token issuance, and audience listener join flows MUST bypass quota and capacity restrictions whenever the organization's plan is Always Free (unrestricted).
- **FR-005**: Admin and Super Admin dashboards MUST display Always Free usage and limits as **Unlimited** (never "Exceeded" or `NaN%`), and MUST clearly distinguish **Always Free Plan** from the limited **Free Plan**.
- **FR-006**: Existing restricted subscription plans MUST remain unaffected.

### Key Entities

- **Plan**: Gains a new canonical `always-free` record with `0` across cap fields indicating unlimited access and `billing_period: 'lifetime'`.
- **Organization**: References the assigned plan via `plan_id` / `plan_slug` (`plan-always-free` / `always-free`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Super Admins can assign **Always Free** to any new or existing organization in under 3 clicks.
- **SC-002**: 100% of event creation, translator broadcast, and audience join requests for **Always Free** organizations succeed regardless of recorded minute usage or listener count.
- **SC-003**: Zero UI rendering defects (`NaN%`, false "Limit Exceeded" badges, or wrong active-plan highlight) appear in Super Admin or Tenant dashboards for Always Free organizations.

## Assumptions

- Numeric `0` for quota/limit fields on `always-free` signifies unlimited (paired with an explicit `isUnlimited` flag on usage payloads for clarity).
- Organization-level suspension (`status: 'suspended'`) and event lifecycle (`ended`/`expired`) remain enforced even for Always Free organizations.
