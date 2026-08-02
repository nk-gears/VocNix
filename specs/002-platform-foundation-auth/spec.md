# Feature Specification: Platform Foundation & Auth

**Feature Branch**: `002-platform-foundation-auth`

**Created**: 2026-07-26

**Status**: Draft

**Input**: User description: "Platform Foundation & Auth (M1 from specs/PROJECT-ROADMAP.md): cross-cutting infrastructure module that every other VocNix module depends on. Scope per the roadmap: scaffold the Node.js backend and Vue.js frontend project structure; provision Supabase and define the initial schema per docs/DB-SCHEMA.md; implement Supabase Auth for users (Super Admin and Tenant Admin roles only); write baseline Row Level Security policies scoping every tenant-scoped table to organization_id; define the Super Admin's explicit cross-tenant access path; set up environment/config management; establish baseline lint/type-check tooling."

## User Scenarios & Testing *(mandatory)*

<!--
  This module is foundational infrastructure with no dedicated end-user screen
  of its own. Its "users" are the two account-holding roles the rest of the
  platform depends on (Super Admin, Tenant Admin) and the engineers building
  every subsequent module on top of it. Each story below is still an
  observable, independently testable outcome — not an implementation task.
-->

### User Story 1 - Organization signs up and its admin logs in securely (Priority: P1)

As a new organization's Tenant Admin, I want to create an account for my
organization and log in with my credentials, so I can start using VocNix
without needing to contact anyone to provision access for me.

**Why this priority**: This is the entry point for every paying customer on
the platform (SPECIFICATION.md §5, §6 trial signup). No other module —
Event Management, Translator, Billing — is reachable without a working
account and login.

**Independent Test**: Can be fully tested by signing up a new organization,
confirming a `users` row (role `tenant_admin`) and an `organizations` row are
created and linked, then logging out and back in with the same credentials
and confirming access is restored to that same organization's context only.

**Acceptance Scenarios**:

1. **Given** no account exists for a given email, **When** someone signs up
   as a new organization, **Then** a Tenant Admin account and its
   organization are created and the user is signed in.
2. **Given** a Tenant Admin has an existing account, **When** they log in
   with correct credentials, **Then** they are granted access scoped to
   their own organization only.
3. **Given** a Tenant Admin enters incorrect credentials, **When** they
   attempt to log in, **Then** access is denied with a generic error that
   does not reveal whether the email exists.
4. **Given** an email address is already registered, **When** someone tries
   to sign up again with that same email, **Then** signup is rejected with a
   clear message rather than creating a duplicate or second organization.

---

### User Story 2 - One organization's data is never visible to another (Priority: P1)

As a Tenant Admin, I want to be certain that no other organization can ever
see or modify my organization's events, translators, usage, or billing
data, so I can trust the platform with sensitive information (attendee
counts, admin contact details, financial data).

**Why this priority**: VocNix is multi-tenant SaaS serving organizations
that include religious and government bodies (SPECIFICATION.md §4). A
cross-tenant data leak is a severe trust failure and directly implements
constitution Principle IV — this is as foundational as login itself.

**Independent Test**: Can be fully tested by creating two organizations with
their own Tenant Admins, then confirming that Organization A's Tenant Admin
cannot read, list, or modify any row belonging to Organization B (events,
translators, usage, invoices, etc.) through any available access path.

**Acceptance Scenarios**:

1. **Given** two organizations each have their own data, **When**
   Organization A's Tenant Admin queries or browses their dashboard, **Then**
   only Organization A's data is ever returned — never Organization B's.
2. **Given** Organization A's Tenant Admin knows or guesses an identifier
   belonging to Organization B's data, **When** they attempt to access it
   directly, **Then** access is denied.
3. **Given** a new tenant-scoped table is added to the schema, **When** it is
   reviewed before release, **Then** it is confirmed to enforce the same
   organization-scoped isolation as existing tables (no table is exempt by
   default).

---

### User Story 3 - Super Admin has an explicit, auditable path across organizations (Priority: P2)

As the Super Admin (platform owner), I want a defined way to view and
support any organization on the platform, so I can operate the business
(support, billing oversight, policy enforcement) without that access being
an accidental side effect of a broad permission bypass.

**Why this priority**: Required for the Super Admin capabilities described
in SPECIFICATION.md §7.1/§8 (which this module unblocks, e.g. the
`001-org-management` feature), but it is sequenced after Stories 1-2
because tenant isolation must exist first for a "cross-tenant exception" to
mean anything.

**Independent Test**: Can be fully tested by logging in as Super Admin,
confirming they can view/act across multiple organizations' data through
the defined access path, and confirming a Tenant Admin account cannot reach
that same cross-tenant path no matter what they try.

**Acceptance Scenarios**:

1. **Given** a Super Admin account, **When** they access platform-wide data
   or a specific organization's data through the designated Super Admin
   path, **Then** access is granted across all organizations.
2. **Given** a Tenant Admin account, **When** they attempt to use the same
   access path a Super Admin would use, **Then** access is denied.
3. **Given** the Super Admin accesses another organization's data, **When**
   that access occurs, **Then** it is recorded distinguishably from that
   organization's own activity (supports constitution Principle IV's
   "auditable" requirement).

---

### User Story 4 - Engineers can stand up a working local/dev environment safely (Priority: P3)

As a developer on this project, I want a documented, repeatable way to
configure Supabase and LiveKit credentials for local development, so I can
build and test other modules without mishandling secrets or needing
tribal knowledge to get started.

**Why this priority**: Necessary for the team to actually build M2–M9 from
`specs/PROJECT-ROADMAP.md` efficiently, but it's a developer-experience
concern rather than a platform capability end customers depend on, so it is
lowest priority in this module.

**Independent Test**: Can be fully tested by a developer following the setup
instructions on a clean machine and reaching a working local environment
(backend + frontend + connected Supabase project) without being handed
secrets outside the project's designated secret-storage mechanism.

**Acceptance Scenarios**:

1. **Given** a developer has appropriate access, **When** they follow the
   project's environment setup instructions, **Then** they end up with
   working local backend and frontend projects connected to a Supabase
   project, without hardcoding credentials into source control.
2. **Given** the codebase, **When** a lint or type-check is run against
   either the backend or frontend, **Then** it completes and reports
   violations rather than silently passing on invalid code.

---

### Edge Cases

- What happens when someone attempts to sign up without selecting/entering
  an organization name? Signup MUST be rejected — an organization record is
  required for every Tenant Admin (per docs/DB-SCHEMA.md, `organization_id`
  is required for the `tenant_admin` role).
- What happens when the Super Admin account itself is created — who
  provisions the very first one? This MUST be a controlled, out-of-band
  provisioning step (not self-service signup), since self-service signup
  only creates Tenant Admin accounts (constitution Principle II: only
  Super Admin and Tenant Admin get platform accounts at all).
- What happens if a Row Level Security policy is missing or misconfigured on
  a tenant-scoped table? This MUST be treated as a release-blocking defect,
  not a runtime warning — access must fail closed (deny by default) rather
  than fail open.
- How does the system behave if Supabase or LiveKit credentials are missing
  or invalid in a given environment? The affected service MUST fail to start
  or clearly report the misconfiguration, rather than running in a degraded,
  silently-insecure state.
- What happens when a Translator or Audience member's link-based session
  attempts to use the Super Admin/Tenant Admin login path? It MUST be
  rejected — this module's authentication is exclusively for Super Admin and
  Tenant Admin; Translators and Audience are explicitly out of scope here
  (constitution Principle II) and are addressed by later modules (M5-M7).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow a new organization to be created together
  with its first Tenant Admin account in a single signup action.
- **FR-002**: The system MUST authenticate Tenant Admin and Super Admin
  accounts via email/password credentials before granting access to any
  protected data.
- **FR-003**: The system MUST restrict platform account creation (login
  credentials) to exactly two roles — Super Admin and Tenant Admin;
  Translators and Audience members MUST NOT be issued platform accounts by
  this module (constitution Principle II).
- **FR-004**: The system MUST reject signup with an email address that is
  already registered, without creating a duplicate account or organization.
- **FR-005**: The system MUST scope every tenant-owned data table (per
  docs/DB-SCHEMA.md: organizations, events, event_languages, translators,
  translator_assignments, broadcast_sessions, listener_snapshots,
  usage_ledger, subscriptions, invoices) so that a Tenant Admin can only
  read or write rows belonging to their own organization.
- **FR-006**: The system MUST deny access by default to any tenant-scoped
  data when no matching organization-scoped permission is established (fail
  closed, not fail open).
- **FR-007**: The system MUST provide a distinct, explicit access path for
  the Super Admin role to read and act across all organizations' data, and
  this path MUST NOT be reachable by the Tenant Admin role.
- **FR-008**: The system MUST record Super Admin actions taken against a
  specific organization's data in a way that is distinguishable from that
  organization's own Tenant Admin activity.
- **FR-009**: The system MUST store Supabase and LiveKit credentials outside
  of source control, through a designated environment/config mechanism.
- **FR-010**: The system MUST provide an initial database schema covering
  every entity listed in docs/DB-SCHEMA.md, available for other modules to
  build on.
- **FR-011**: The system MUST provide baseline lint and type-check tooling
  for both the backend and frontend codebases that reports violations rather
  than passing silently on invalid code.

### Key Entities

- **Organization**: A tenant on the platform; the unit every other
  tenant-scoped entity is isolated by. Created at signup.
- **User (Super Admin / Tenant Admin)**: A platform account holder with a
  role of `super_admin` (platform-wide, not tied to an organization) or
  `tenant_admin` (tied to exactly one organization). The only two roles that
  get login credentials under this module.
- **Access Policy Boundary**: The enforced rule that ties every
  tenant-scoped table to the acting user's organization, with a distinct,
  logged exception path for the Super Admin role. Not a UI-visible entity,
  but the core contract this module delivers to every later module.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new organization can sign up and its Tenant Admin can be
  logged in and viewing their (empty) dashboard in under 2 minutes.
- **SC-002**: In isolation testing across at least two organizations, 0
  instances of one organization's data being readable or writable by
  another organization's Tenant Admin.
- **SC-003**: 100% of Super Admin actions taken on a specific organization's
  data are attributable to the Super Admin and distinguishable from that
  organization's own activity, when reviewed afterward.
- **SC-004**: 100% of the entities defined in docs/DB-SCHEMA.md are present
  and usable by a dependent module without requiring schema changes to
  onboard a first consumer (e.g. the `001-org-management` feature).
- **SC-005**: A developer with appropriate access can reach a fully working
  local environment (frontend + backend + connected Supabase project) by
  following documented steps alone, without receiving secrets through an
  insecure channel (e.g. plaintext chat, committed files).

## Assumptions

- "Admin Role" login here covers only Super Admin and Tenant Admin, per
  constitution Principle II and docs/DB-SCHEMA.md's `users` table
  design — Translators and Audience remain link/password-based and are
  explicitly out of scope for this module (covered by later modules M5-M7).
- Authentication is standard email/password via Supabase Auth; no SSO/OAuth
  requirement was specified in the source material, so none is assumed for
  V1.
- The very first Super Admin account is provisioned out-of-band (e.g.
  directly in Supabase or via a one-time setup script), not through
  self-service signup, since self-service signup only ever creates Tenant
  Admin accounts.
- "Baseline lint/type-check tooling" means the tooling exists and runs
  successfully — it does not imply any specific CI platform, which is an
  implementation decision left to `/speckit-plan`.
- This module does not include password-reset flows, email verification, or
  MFA; those are reasonable near-term hardening but were not called out in
  SPECIFICATION.md and are left as a follow-up rather than blocking this
  foundational module.
