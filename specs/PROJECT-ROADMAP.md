# VocNix — Project Roadmap: High-Level Tasks by Module

**Purpose**: A project-wide map of VocNix broken into modules, each a future
Spec Kit feature. This is **not** a generated `tasks.md` (Spec Kit generates
that per-feature from `spec.md` + `plan.md`) — it's the input for deciding
what to run `/speckit-specify` against next, and in what order.

**Source**: SPECIFICATION.md, docs/DB-SCHEMA.md, mock/* pages, and
`.specify/memory/constitution.md` (v1.0.0).

**Status legend**: 🟢 Spec drafted · ⚪ Not started

---

## Module Map & Suggested Build Order

```mermaid
flowchart TD
    M1[M1: Platform Foundation & Auth] --> M2[M2: Organization Management — Super Admin]
    M1 --> M3[M3: Tenant Onboarding & Org Settings]
    M3 --> M4[M4: Event Management]
    M4 --> M5[M5: Link & Room Provisioning]
    M5 --> M6[M6: Translator Broadcast]
    M5 --> M7[M7: Audience Listening]
    M4 --> M8[M8: Usage Tracking & Plan Enforcement]
    M3 --> M9[M9: Billing & Subscription]
    M8 --> M9
    M2 -.oversight of.-> M3
    M2 -.oversight of.-> M9
```

Foundation (M1) unblocks everything. M2 (Super Admin) and M3 (Tenant onboarding)
can proceed in parallel once M1 lands. Event Management (M4) is the hinge
feature — Translator (M6) and Audience (M7) modules both depend on the
"room" concept (`event_languages`) it creates.

---

## M1 — Platform Foundation & Auth 🟢

Cross-cutting infrastructure every other module depends on. No end-user
value on its own; must exist before M2+. Spec/plan/tasks:
[`specs/002-platform-foundation-auth/`](002-platform-foundation-auth/spec.md)

- [x] Scaffold Node.js backend project structure (`api/`) and Vue.js frontend project structure (`web/`)
- [x] Provision Supabase project; define initial schema per `docs/DB-SCHEMA.md` (organizations, users, subscriptions, invoices, events, event_languages, translators, translator_assignments, broadcast_sessions, listener_snapshots, usage_ledger, admin_action_log)
- [x] Implement Supabase Auth for `users` (Super Admin, Tenant Admin roles only, per constitution Principle II)
- [x] Write baseline Row Level Security policies scoping every tenant-scoped table to `organization_id` (constitution Principle IV)
- [x] Define the Super Admin cross-tenant access path (`is_super_admin()` RLS branch, not a blanket RLS bypass)
- [x] Set up environment/config management for Supabase keys (shared root `.env`); LiveKit credentials deferred to M6
- [x] Establish baseline lint/type-check tooling for both `api/` and `web/`

---

## M2 — Organization Management (Super Admin) 🟢

**Spec, plan, tasks**: [`specs/001-org-management/`](001-org-management/spec.md)

- [x] Run `/speckit-plan` for `001-org-management`
- [x] Run `/speckit-tasks` for `001-org-management`
- [x] Implement: organization list (search/filter), org detail view
- [x] Implement: suspend / reactivate organization
- [x] Implement: manual plan change, trial extension
- [x] Implement: Tenant Admin impersonation
- [x] Implement: admin action log (who did what, when)

---

## M3 — Tenant Onboarding & Organization Settings 🟢

The Tenant Admin side of "organization management" — distinct from M2 per
the assumption documented in `001-org-management/spec.md`. Spec/plan/tasks:
[`specs/003-tenant-onboarding/`](003-tenant-onboarding/spec.md)

- [x] Sign-up flow: create organization + Tenant Admin account, start 3-day trial, no card required (SPEC §6) — delivered by `002-platform-foundation-auth`
- [x] Own-organization settings: name, contact, logo (Pro+ custom branding per §8)
- [x] Trial → read-only lockout behavior when trial ends without a plan
- [x] Tenant Admin usage dashboard: minutes used vs. limit, active events vs. limit, 90% warning banner (§8)
- [x] `[NEEDS CLARIFICATION]` Trial credit-card requirement timing (upfront vs. after trial) — explicitly deferred to M9 (Billing & Subscription), since this module's read-only lockout is correct regardless of the answer; see `003-tenant-onboarding/spec.md`'s Assumptions

---

## M4 — Event Management 🟢

The hinge module: everything a Tenant Admin does to set up a translated
event, and the entity that Translator/Audience modules attach to. Spec/plan/tasks:
[`specs/004-event-management/`](004-event-management/spec.md)

- [x] Create event: title, date/time, location, target languages (§8) — also creates each language's room (`event_languages`) with securely-generated tokens; full link/QR/reset UX remains M5's
- [x] Enforce plan limits at creation time (active-event count, languages-per-event) — server-side per constitution Principle III
- [x] View all events (upcoming/live/past) in one list
- [x] End an event from the dashboard (stops all its active rooms)
- [x] `only_assigned_translator_can_broadcast` toggle per event (§7.2) — stored by this module; flagged as an open reconciliation item since enforcement is M6's, per SPEC §14.6/§14.7
- [x] `[NEEDS CLARIFICATION]` Is "Event Co-ordinator" a distinct role or a Tenant Admin permission subset? — explicitly left unresolved; this module's authorization checks assume `tenant_admin` only, flagged in `004-event-management/spec.md`'s Assumptions for revisiting if ratified later

---

## M5 — Link & Room Provisioning 🟢

Turns an event's chosen languages into the actual translator/audience
"rooms" (`event_languages`), per the Link Security Model (§9). Spec/plan/tasks:
[`specs/005-link-provisioning/`](005-link-provisioning/spec.md)

- [x] Generate `event_languages` row per language: translator link token + password hash, audience link token — created at event-creation time by `004-event-management`
- [x] Encode links so org/room details aren't visible/guessable in the URL (constitution Principle II)
- [x] Generate QR code for each audience link
- [x] Regenerate link (rotate token) — must immediately invalidate the previous one
- [x] Reset translator password without affecting the audience link
- [x] Assign a translator to a room + send email invite (§7.2) — invite is returned to the Tenant Admin to send manually; automated email delivery is deferred (see spec.md's Assumptions)
- [x] `[NEEDS CLARIFICATION]` Audience link expiry: fixed +24h vs. permanent vs. configurable per event — open decision, SPEC §14.3; explicitly deferred to whichever module serves the link (`M7`), since this module never gates access itself — see spec.md's Assumptions

---

## M6 — Translator Broadcast 🟢

Spec/plan/tasks: [`specs/006-translator-broadcast/`](006-translator-broadcast/spec.md)

- [x] Translator link entry: password auth into a specific room (no platform account)
- [x] Start / Pause / Resume broadcasting — Pause mutes audio without dropping the WebRTC/LiveKit connection (constitution Principle V)
- [x] Live listener count display, session minute timer
- [x] Wire broadcast start/stop/pause into `broadcast_sessions` (started_at, ended_at, paused_seconds, minutes_translated)
- [x] Roll `broadcast_sessions.minutes_translated` into `usage_ledger`
- [x] Auto-stop translation when the org's monthly minute cap is hit, with a notification (§8)
- [x] `[NEEDS CLARIFICATION]` Translator auth model: password-only vs. optional "only logged-in assigned translator" — resolved as an email-confirmation gate (not a login account) when `only_assigned_translator_can_broadcast` is on; see spec.md's Assumptions

---

## M7 — Audience Listening 🟢

Spec/plan/tasks: [`specs/007-audience-listening/`](007-audience-listening/spec.md)

- [x] Audience link entry: no auth, select language, see available languages for the event
- [x] Play / Stop Audio controls
- [x] Periodic listener-count sampling into `listener_snapshots` for live counts and dashboard charts — piggybacked on `006`'s existing translator heartbeat rather than a second polling job
- [x] Graceful "translator not broadcasting yet / paused" state for listeners
- [x] Listener identity persists across page refreshes via a `localStorage` UUID, reused as the LiveKit participant identity (explicit user requirement)

---

## M8 — Usage Tracking & Plan Enforcement 🟢

Cross-cutting with M4/M6, called out separately because it's revenue-critical
(constitution Principle III) and touched by multiple modules. Audited and
formalized (no new code needed — already satisfied by M1/M3/M6/M4's design):
[`specs/008-usage-tracking/`](008-usage-tracking/spec.md)

- [x] Central `usage_ledger` write path (single source of truth, not per-module ad hoc writes) — confirmed sole writer is `006`'s `finalizeSession()`
- [x] Monthly rollup by `billing_period` for the usage dashboard (M3) and Super Admin oversight (M2) — confirmed both share `api/src/lib/planLimits.ts`/`billingPeriod.ts`
- [x] Hard-stop vs. overage enforcement at the `usage_ledger`/`subscriptions` boundary — hard-stop implemented and verified (start-time rejection + mid-session auto-stop)
- [x] `[NEEDS CLARIFICATION]` Overage policy: hard-stop vs. per-minute billed overage — resolved as hard-stop only for V1; per-minute overage remains an explicit, un-foreclosed future decision for `M9` if adopted later

---

## M9 — Billing & Subscription 🟢

Redesigned per explicit user instruction around an offline voucher/redeem-code
model instead of an online payment gateway (some countries can't reliably use
one). Spec/plan/tasks: [`specs/009-billing-subscription/`](009-billing-subscription/spec.md)

- [x] View current plan, renewal date — redemption-driven, not self-service upgrade/downgrade (no payment gateway in V1)
- [x] Download past invoices — exposed as data records (amount/date/plan/status); actual PDF generation is explicitly out of scope, see spec.md's Assumptions
- [x] Cancel subscription (remains active until period end) — "won't renew" marker, lazily lapses to `cancelled` (read-only) at period end via the same `ensureReadOnlyIfLapsed()` helper `003`/`009` now share
- [x] Super Admin revenue summary: total + per-plan breakdown from redeemed voucher codes (MRR/signups/cancellations in the original bullet don't apply 1:1 to a non-recurring voucher model — revenue is recognized on redemption, not subscription events)
- [x] `[NEEDS CLARIFICATION]` Recording feature (§10/§7.2) — still confirmed out of scope for V1; not touched by this module

### Addendum — 010: Admin Event Moderation 🟢

Additive patch, not a new module — abuse-prevention lever requested after M9 shipped.
Super Admin can pause/resume a single event (`events.admin_paused`), independent of
the org-level suspend and the event's own upcoming/live/ended lifecycle. Pausing
force-ends any active broadcast and blocks translator/audience access with
`403 SUBSCRIPTION_PAUSED`. Spec: [`specs/010-admin-event-moderation/spec.md`](010-admin-event-moderation/spec.md)

### Addendum — 011: LiveKit Server Configuration Management 🟢

Additive patch, not a new module — moves self-hosted LiveKit credentials out of `.env` and
into a new `livekit_configs` table, fully Super Admin-managed (add/edit/delete/set-default).
Super Admin can map a specific LiveKit server to an organization (default routing) and,
independently, override it for a single event (e.g. to route around an outage on the org's
usual server). Resolution: event mapping → organization mapping → platform default, computed
fresh on every LiveKit-dependent action. `.env`'s `LIVEKIT_*` vars are no longer read at
runtime. Spec: [`specs/011-livekit-config-management/spec.md`](011-livekit-config-management/spec.md)

---

## Explicitly Out of Scope (do not schedule tasks for these — constitution Principle I / Development Workflow gate)

- AI/machine translation
- Video streaming
- Recording or playback of sessions (V1.1 candidate only — see M9)
- Audience chat/Q&A
- Translator-to-translator relay/handover
- Native mobile apps
- SMS/phone dial-in

---

## Next Steps

1. Run `/speckit-plan` for `001-org-management` (M2) to produce its
   implementation plan, then `/speckit-tasks` for its detailed task list.
2. Run `/speckit-specify` for M1 (Platform Foundation & Auth) next, since
   M2–M9 all depend on the Supabase schema + RLS + auth groundwork it covers.
3. As each module gets its own `/speckit-specify` → `/speckit-plan` →
   `/speckit-tasks`, replace its checklist above with a link to that
   feature's `spec.md`, matching the M2 entry's format.
