<!--
Sync Impact Report (v1.1.0)
- Version change: 1.0.0 → 1.1.0 (MINOR — resolved two previously-open product
  decisions with concrete implementation answers; no principle redefined or
  removed)
- Modified principles: none
- Modified sections: Open Product Decisions — items 1 (Overage policy) and 5
  (Translator auth model) marked Resolved with a citation to the feature that
  resolved them; items 2/3/4/6 annotated "Still open" with the current
  as-implemented posture, so future specs don't have to re-derive it
- Added sections: none
- Removed sections: none
- Templates requiring updates: none (no principle text changed, only the
  Open Product Decisions status annotations)
- Follow-up TODOs: none

Sync Impact Report (v1.0.0, superseded by the entry above)
- Version change: [TEMPLATE] → 1.0.0 (initial ratification)
- Modified principles: n/a (first fill of template placeholders)
- Added sections: I. Human-Interpreted Audio Only, II. Link-Based Identity for
  Translators & Audience, III. Server-Enforced Plan Limits, IV. Multi-Tenant
  Isolation via Supabase RLS, V. Uninterrupted Pause/Resume, VI. Lean
  Supabase-Native Stack; Technology Stack (Non-Negotiable); Open Product
  Decisions (Must Not Be Silently Assumed); Development Workflow & Quality Gates
- Removed sections: none (template placeholders only)
- Templates requiring updates:
  - ✅ .specify/templates/plan-template.md (generic "Constitution Check" gate,
    no project-specific references to change)
  - ✅ .specify/templates/spec-template.md (no constitution-specific tokens)
  - ✅ .specify/templates/tasks-template.md (no constitution-specific tokens)
  - ✅ .claude/skills/speckit-*/SKILL.md (generic, no stale agent-specific
    references found)
- Follow-up TODOs: none — RATIFICATION_DATE set to project bootstrap date per
  user instruction.
-->

# VocNix Constitution

## Core Principles

### I. Human-Interpreted Audio Only (NON-NEGOTIABLE)
VocNix streams live, human-interpreted audio. There is no machine/AI
translation and no video. Every feature MUST be scoped to audio-only,
human-in-the-loop interpretation unless a future amendment to this
constitution explicitly changes V1 scope.
**Rationale**: This is the core product differentiator (SPECIFICATION.md §1,
§10) and a hard boundary stakeholders have already drawn for V1. Silently
adding ASR/MT or video "while we're at it" would misrepresent the product.

### II. Link-Based Identity for Translators & Audience
Translators and Audience/Listeners MUST NOT be modeled as platform user
accounts (no rows in `users`). They are authenticated solely via securely
encoded, per-room link tokens (`event_languages.translator_link_token`,
`audience_link_token`), with a password hash required for the translator
link. Links MUST NOT expose organization, event, or room identifiers in
plain/guessable form. Regenerating a link MUST immediately invalidate the
previous token.
**Rationale**: Matches the platform's `users` table design (only
`super_admin` and `tenant_admin` get accounts — docs/DB-SCHEMA.md) and the
zero-friction, no-signup promise to translators and audiences
(SPECIFICATION.md §5, §9). An "Event Co-ordinator" role or an optional
"only logged-in translator can broadcast" mode (§7.2, §9) is an explicitly
open reconciliation item — see the Open Product Decisions section — and MUST
NOT be implemented as a de facto platform account for translators without
revisiting this principle.

### III. Server-Enforced Plan Limits
Minutes/month, concurrent active events, and languages-per-event limits
(SPECIFICATION.md §6) MUST be enforced in the backend against
`subscriptions` and `usage_ledger`, never solely in client-side UI. When the
monthly minute cap is reached, active translation MUST be stopped
server-side and the affected parties notified; a 90%-usage warning MUST be
computed from `usage_ledger`, not estimated client-side.
**Rationale**: Plan limits are the core of the subscription business model
(SPECIFICATION.md §8 Usage Dashboard). A client-only check is trivially
bypassed and would directly leak revenue.

### IV. Multi-Tenant Isolation via Supabase RLS
Every tenant-scoped table (`organizations`, `events`, `event_languages`,
`translators`, `translator_assignments`, `broadcast_sessions`,
`listener_snapshots`, `usage_ledger`, `subscriptions`, `invoices`) MUST have
Supabase Row Level Security policies that scope access to the caller's
`organization_id`. Application code MUST NOT rely on client-side filtering
or ad-hoc query constraints as the sole tenant boundary. Super Admin access
that crosses tenant boundaries (e.g., impersonation, platform-wide
dashboards per §8) MUST go through an explicit, auditable RLS
policy/service-role path, not a bypass of RLS entirely by default.
**Rationale**: VocNix is multi-tenant SaaS; a cross-tenant data leak (e.g.,
one church seeing another's listener counts or translator passwords) is a
severe trust failure for a platform whose customers include religious and
government bodies (§4).

### V. Uninterrupted Pause/Resume
Translator Pause MUST mute outgoing audio without closing the underlying
WebRTC/WebSocket session or LiveKit room connection. Resume MUST NOT require
audience listeners to reconnect or re-select their language. Session/connection
churn on pause is treated as a defect, not an acceptable side effect.
**Rationale**: SPECIFICATION.md §5 and §8 explicitly define Pause as "mutes
the audio without dropping the connection" — this is a stated UX guarantee,
not an implementation detail left to convenience.

### VI. Lean, Supabase-Native Stack
Prefer Supabase-native primitives (Auth, RLS, Realtime/Postgres Changes,
Storage) over hand-rolled equivalents. Do not introduce additional backend
services, databases, or infrastructure beyond what SPECIFICATION.md §13
specifies (Node.js, Vue.js, Supabase, WebRTC/WebSockets, self-hosted LiveKit)
without amending this constitution first. Do not build abstractions,
plan tiers, or role variants beyond what V1 scope (§10) requires.
**Rationale**: This is a solo/small-team MVP bootstrap. Every extra moving
part is operational burden with no engineering team to carry it; YAGNI
applies doubly here.

## Technology Stack (Non-Negotiable)

- **Backend**: Node.js
- **Frontend**: Vue.js
- **Database & Auth**: Supabase (Postgres, free tier initially), enforced
  via Row Level Security (Principle IV)
- **Realtime audio transport**: WebRTC and WebSockets
- **Media/SFU platform**: LiveKit, self-hosted

Changing any element of this stack requires a constitution amendment
(see Governance), not a unilateral implementation choice during planning.

## Open Product Decisions (Must Not Be Silently Assumed)

SPECIFICATION.md §14 lists stakeholder decisions that are **not yet
resolved**. Any `/speckit-specify` or `/speckit-plan` output that touches
these areas MUST explicitly flag the open question and state which
assumption it is proceeding under, rather than silently picking one:

1. ~~Overage policy: hard-stop at monthly minute cap vs. per-minute billed
   overage.~~ **Resolved (`008-usage-tracking`): hard-stop only for V1.**
   Per-minute billed overage remains a legitimate future decision, not
   foreclosed, but requires payment/invoicing capability (`M9`) this project
   doesn't have yet — do not silently build it without a corresponding
   constitution amendment.
2. Audience link expiry: fixed (event date + 24h) vs. permanently valid vs.
   configurable per event. **Still open** — `005-link-provisioning` issues/
   rotates tokens without an expiry timestamp; enforcement (if any) is left to
   whichever module actually serves the audience link (`007-audience-listening`
   does not enforce an expiry either — it only checks the parent event's
   `ended` status).
3. Trial credit card requirement: upfront vs. only after trial ends. **Still
   open** — `003-tenant-onboarding`'s read-only lockout is correct under either
   answer, per that feature's own Assumptions.
4. Role model: is "Event Co-ordinator/Admin" a distinct `users.role` or a
   permission subset of Tenant Admin? **Still open** — `004-event-management`
   assumes every event action is performed by `tenant_admin` only.
5. ~~Translator auth model: password-only per link vs. optional
   "only assigned/logged-in translator can broadcast" per event.~~
   **Resolved (`006-translator-broadcast`): password-only by default, with an
   email-confirmation gate (not a login account) when a room's
   `only_assigned_translator_can_broadcast` toggle is on.** No Translator
   `users` row was introduced; Principle II remains intact.
6. Recording feature: confirmed out of scope for V1, but a candidate for a
   near-term V1.1 — must not be scope-crept into V1 work. **Still out of
   scope** — no module through `M8` has touched this.

## Development Workflow & Quality Gates

- Every feature spec/plan MUST identify which Core Principle(s) it touches
  and how it complies, particularly Principles II, III, and IV (identity,
  billing enforcement, tenant isolation) since violations there are
  security- or revenue-critical.
- Schema changes MUST be reconciled against `docs/DB-SCHEMA.md`; if the
  implementation diverges from that draft ERD, update the doc in the same
  change, not as follow-up debt.
- New RLS policies MUST be reviewed for the specific case of Super Admin
  cross-tenant access (impersonation, platform dashboards) since that is the
  one legitimate, intentional exception to Principle IV.
- Out-of-scope V1 features (AI/MT, video, recording/playback, audience
  chat, translator relay/handover, native mobile apps, SMS/phone dial-in —
  SPECIFICATION.md §10) MUST be rejected or explicitly deferred, not
  quietly implemented as a "nice to have while we're here."

## Governance

This constitution supersedes ad-hoc practice for VocNix. Amendments require:
1. A documented rationale (what changed and why) recorded in the Sync Impact
   Report at the top of this file.
2. A version bump per semantic versioning: MAJOR for backward-incompatible
   principle removal/redefinition, MINOR for new principles/sections or
   materially expanded guidance, PATCH for clarifications/wording.
3. Propagation check across `.specify/templates/*.md` and installed
   `speckit-*` skills for stale references.

All specs, plans, and task lists produced via the Spec Kit workflow MUST be
checked against this constitution before implementation begins. Complexity
or deviation from a Core Principle MUST be justified in the plan's
"Complexity Tracking" section, not silently introduced.

**Version**: 1.1.0 | **Ratified**: 2026-07-22 | **Last Amended**: 2026-08-01
