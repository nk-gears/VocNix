# VocNix — Database Schema (Draft ERD)

Derived from `SPECIFICATION.md` (§7 Roles, §8 Key Features, §9 Link Security Model, §6 Subscription Plans). This is a first-pass logical model for review — not yet tied to a specific engine (Supabase/Postgres per §13 of the spec).

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ USERS : "has"
    ORGANIZATIONS ||--o{ EVENTS : "runs"
    ORGANIZATIONS ||--o{ TRANSLATORS : "maintains directory of"
    ORGANIZATIONS ||--o{ SUBSCRIPTIONS : "has history of"
    ORGANIZATIONS ||--o{ INVOICES : "billed via"
    ORGANIZATIONS ||--o{ USAGE_LEDGER : "accrues"

    EVENTS ||--o{ EVENT_LANGUAGES : "broadcasts in"
    EVENTS }o--|| USERS : "created by"

    EVENT_LANGUAGES ||--o| TRANSLATOR_ASSIGNMENTS : "assigned via"
    EVENT_LANGUAGES ||--o{ BROADCAST_SESSIONS : "logs"
    EVENT_LANGUAGES ||--o{ LISTENER_SNAPSHOTS : "samples"
    EVENT_LANGUAGES ||--o{ USAGE_LEDGER : "generates"

    TRANSLATORS ||--o{ TRANSLATOR_ASSIGNMENTS : "fulfills"

    ORGANIZATIONS {
        uuid id PK
        string name
        string slug
        string segment
        string plan
        string status
        timestamp trial_ends_at
        timestamp created_at
        timestamp updated_at
    }

    USERS {
        uuid id PK
        uuid organization_id FK "null for super_admin"
        string role
        string name
        string email
        string password_hash
        timestamp created_at
    }

    SUBSCRIPTIONS {
        uuid id PK
        uuid organization_id FK
        string plan
        string status
        int minutes_limit
        int event_limit
        int language_limit
        timestamp current_period_start
        timestamp current_period_end
        timestamp created_at
    }

    INVOICES {
        uuid id PK
        uuid organization_id FK
        uuid subscription_id FK
        decimal amount
        string status
        timestamp issued_at
        string pdf_url
    }

    EVENTS {
        uuid id PK
        uuid organization_id FK
        uuid created_by FK "users.id"
        string title
        string location
        timestamp starts_at
        string status
        string default_speaker_language
        boolean only_assigned_translator_can_broadcast
        timestamp created_at
        timestamp updated_at
    }

    EVENT_LANGUAGES {
        uuid id PK
        uuid event_id FK
        string language_code
        string translator_link_token UK
        string translator_password_hash
        string audience_link_token UK
        string status
        timestamp created_at
        timestamp updated_at
    }

    TRANSLATORS {
        uuid id PK
        uuid organization_id FK
        string name
        string email
        timestamp created_at
    }

    TRANSLATOR_ASSIGNMENTS {
        uuid id PK
        uuid event_language_id FK UK "one active assignment per room"
        uuid translator_id FK
        timestamp invited_at
        timestamp accepted_at
    }

    BROADCAST_SESSIONS {
        uuid id PK
        uuid event_language_id FK
        timestamp started_at
        timestamp ended_at
        int paused_seconds
        decimal minutes_translated
    }

    LISTENER_SNAPSHOTS {
        uuid id PK
        uuid event_language_id FK
        int listener_count
        timestamp captured_at
    }

    USAGE_LEDGER {
        uuid id PK
        uuid organization_id FK
        uuid event_id FK
        uuid event_language_id FK
        decimal minutes
        string billing_period "e.g. 2026-07"
        timestamp recorded_at
    }
```

---

## Table Reference

### `organizations`
The tenant. One row per signed-up organization (church, conference, NGO, etc).
| Column | Notes |
|---|---|
| `plan` | denormalized "current plan" (`basic` / `pro` / `enterprise`) for fast checks; full history lives in `subscriptions` |
| `status` | `trial` / `active` / `read_only` / `suspended` / `cancelled` — drives §6 trial read-only lockout and Super Admin suspend/reactivate (§7.1) |
| `trial_ends_at` | 3-day trial per §6 |
| `suspended_prior_status` | nullable — set to the org's status immediately before a Super Admin suspend, so Reactivate (001-org-management FR-005) restores it exactly; cleared on reactivate |
| `contact_email` / `contact_phone` | nullable — Tenant Admin-editable organization contact info (003-tenant-onboarding FR-007) |
| `logo_url` | nullable — public URL into the `organization-logos` Storage bucket; Pro/Enterprise only (003-tenant-onboarding FR-008), preserved across plan downgrades (FR-011) |
| `cancel_at_period_end` | boolean, default false — Tenant Admin "won't renew" marker (009-billing-subscription FR-009); cleared automatically by any successful voucher redemption |
| `livekit_config_id` | nullable FK → `livekit_configs.id`, `on delete set null` (011-livekit-config-management) — Super Admin-only mapping to a specific self-hosted LiveKit server for this organization's events; null falls back to the platform default |

Note: `status = 'read_only'` (lapsed trial) and `status = 'cancelled'` (won't-renew marker +
lapsed paid period) are both lazily persisted by the same `003-tenant-onboarding`/
`009-billing-subscription`-shared `ensureReadOnlyIfLapsed()` function, the first time either
lapse condition is touched by any request — not by a scheduled job. Any future module gating
event/broadcast creation on organization status MUST call this same helper rather than
re-deriving either lapse condition.

### `admin_action_log`
Audit trail of Super Admin actions taken against a specific organization (suspend, reactivate,
plan change, trial extension, impersonation start/end), distinguishable from that organization's
own self-service activity (constitution Principle IV; 002-platform-foundation-auth FR-008;
001-org-management FR-007/FR-011).
| Column | Notes |
|---|---|
| `actor_user_id` | the Super Admin who performed the action |
| `organization_id` | nullable — the org acted upon, if any |
| `action` | short machine-readable string, e.g. `suspend`, `plan_change:basic->pro` |

### `users`
Login accounts — **only** Super Admin and Tenant Admin per §7.1 (Translators and Audience never get a platform account; they use links/passwords).
| Column | Notes |
|---|---|
| `organization_id` | nullable — `null` for `super_admin` role, required for `tenant_admin` |
| `role` | `super_admin` \| `tenant_admin` |

### `subscriptions`
Billing plan history for an org (current + past). Snapshots the plan limits at the time so historical invoices stay meaningful even if plan pricing changes later.
| Column | Notes |
|---|---|
| `change_source` | `self_service` \| `super_admin_manual` \| `voucher_redemption` — distinguishes a Super Admin's manual plan change (001-org-management FR-006/FR-007) or a Tenant Admin's voucher redemption (009-billing-subscription) from a future self-service (paid) upgrade |

### `invoices`
Maps to §8 "Download past invoices". One row per billing cycle charge. Under the offline voucher model (009-billing-subscription), every row is created by a redemption: `status` is always `'paid'` (redemption is only reachable after the customer has already paid offline) and there is no `pdf_url`/payment-processor reference — see that feature's Assumptions for why PDF generation and real payment-gateway integration are both explicitly out of scope for V1.

### `redeem_codes`
NEW (009-billing-subscription). Offline-payment voucher codes: a Super Admin generates a unique, single-use code carrying a `plan`, `duration_days`, and `amount`; a Tenant Admin redeems it to activate/extend their organization's plan, which creates a `subscriptions` row (`change_source='voucher_redemption'`) and an `invoices` row. Replaces online payment entirely for V1 — no card is ever collected on-platform (this also finally resolves the constitution's previously-open "trial credit card timing" question, since the question is moot under this model).
| Column | Notes |
|---|---|
| `code` | unique, human-typeable (short, uppercase) — distinct from the longer link tokens used elsewhere, since a voucher is meant to be typed in by hand |
| `status` | `unused` \| `redeemed` — single-use, claimed via an atomic `UPDATE ... WHERE status='unused'` so the guarantee holds under concurrent redemption attempts |
| `redeemed_by_organization_id` | nullable until redeemed |

### `events`
One row per event (§8 Event Management). `only_assigned_translator_can_broadcast` is the toggle from the technical notes (§7.2) — if true, only the translator in `translator_assignments` can authenticate into that room, not just anyone with the password.
| Column | Notes |
|---|---|
| `admin_paused` | boolean, default `false` (`010-admin-event-moderation`) — Super Admin-only abuse-prevention lever, independent of the Tenant-Admin-owned `status` lifecycle. When true, translator login/start and all audience room access return `403 SUBSCRIPTION_PAUSED`; pausing also force-ends any active broadcast session for the event (reusing `006`'s `finalizeSession`/LiveKit disconnect) and is logged to `admin_action_log` as `event_pause`/`event_unpause` |
| `livekit_config_id` | nullable FK → `livekit_configs.id`, `on delete set null` (011-livekit-config-management) — per-event override, takes precedence over the organization's own mapping; null falls back to the organization's mapping, then the platform default |

### `event_languages`
The actual "room" — one per language added to an event (§5, §9). Holds both link tokens:
- `translator_link_token` + `translator_password_hash` → private link (§9)
- `audience_link_token` → public link, QR-encodable (§8 Link Management)

Regenerating a link (§9: *"Links can be regenerated... immediately invalidating previous links"*) = rotating the relevant token column.

### `translators`
Org-scoped address-book of interpreters, so Tenant Admins can reassign the same person across events without re-typing their email each time (§7.2: "Assigns Translator... email sent to translator").

### `translator_assignments`
Links a `translator` to a specific `event_language` room. Kept as its own table (rather than a column on `event_languages`) so re-assignment/history is preserved, and so an unassigned room (nobody invited yet, password-only access) is representable.

### `broadcast_sessions`
One row per Start→End broadcast cycle within a room (§5 Translator: Start/Pause/Resume). Pausing doesn't close the session, just accumulates `paused_seconds`; `minutes_translated` is what rolls up into `usage_ledger` and the plan's monthly minute cap (§6, §8 Usage Dashboard).
| Column | Notes |
|---|---|
| `paused_at` | nullable — set while a pause is in progress (006-translator-broadcast); cleared on Resume, with the elapsed gap folded into `paused_seconds` |

Implemented by `006-translator-broadcast` against LiveKit (self-hosted): room name = `event_languages.id`; translator LiveKit identity is `translator-<eventId>-<languageCode>` (stable, human-readable). `event_languages.status` cycles `inactive → live → paused → live → inactive` across Start/Pause/Resume/End, and is the field `007-audience-listening` reads to show its graceful not-started/live/paused states.

### `listener_snapshots`
Periodic sampling of concurrent listener count per room, for the "live listener count" UI (§5, §8) and dashboard charts — not a durable audience log, just enough for the live/near-live graph. Populated by `006-translator-broadcast`'s existing translator heartbeat (not a separate job) each time it ticks during an active broadcast; consumed read-only by `007-audience-listening`, whose own listener-count display queries LiveKit directly instead for freshness. Listener LiveKit identity is `audience-<localStorage UUID>` (`007`), kept stable across page refreshes.

### `usage_ledger`
The source of truth for "minutes used this month vs. plan limit" (§8 Usage Dashboard) and the 90%-warning / hard-stop behavior (§8). One row per billing-relevant chunk of translated minutes, tagged with `billing_period` for fast monthly rollups.

`008-usage-tracking` audited this table's write path and confirmed exactly one writer exists — `006-translator-broadcast`'s `finalizeSession()` — never a per-feature ad hoc insert; every consumer (`001`, `003`, `004`, `006`) reads limits via the shared `api/src/lib/planLimits.ts`/`billingPeriod.ts` helpers. The overage-billing question (§14.2) is resolved as **hard-stop only for V1** (no per-minute billed overage) — see `008-usage-tracking/spec.md`'s Assumptions and the constitution's Open Product Decisions section.

### `livekit_configs`
Super Admin-managed self-hosted LiveKit server registry (`011-livekit-config-management`),
replacing the single `.env` `LIVEKIT_*` triple entirely — nothing in `api/` reads those env vars
at runtime anymore.
| Column | Notes |
|---|---|
| `name` | Super Admin-facing label, e.g. "Primary (US)" |
| `url` | `ws://`/`wss://` LiveKit server URL |
| `api_key` / `api_secret` | stored in **plaintext**, an explicit Super Admin-instructed trade-off (not an oversight) — mitigated by the table being reachable only through the existing Super-Admin-only trust boundary (`is_super_admin()` RLS + `requireSuperAdmin` middleware), same posture as `admin_action_log` |
| `is_default` | boolean; a partial unique index enforces at most one `true` row. The one marked default is the fallback whenever an event/organization has no explicit mapping. Deleting the current default is rejected by application code (`livekitConfigs.service.ts`) — there must always be exactly one once any config exists |

Resolution order, computed fresh on every LiveKit-dependent action (no caching layer, so edits take
effect immediately per spec.md SC-002): **event's own `livekit_config_id`** → **its organization's
`livekit_config_id`** → **the config with `is_default = true`**. Implemented once in
`api/src/lib/livekit/resolveConfig.ts` and shared by `006-translator-broadcast` and
`007-audience-listening`, which both already operate via the service-role client (documented RLS
exception) and so read this table the same way. The initial default row is seeded out-of-band from
the pre-existing `.env` `LIVEKIT_*` values at migration time (a one-off script, not committed to
the migration file, so no secret is ever checked into git history).

---

## Open questions this schema surfaces (tie back to §14 Open Decisions)

1. **Overage billing (§14.2)** — resolved as hard-stop only for V1 (`008-usage-tracking`). If a future version bills overages per-minute instead, `usage_ledger` would need a `billable` / `overage_rate` flag, and `invoices` would need a line-items table rather than a flat `amount`.
2. **Link expiry (§14.3)** — if audience link expiry becomes configurable per event, add `audience_link_expires_at` to `event_languages` (currently implied as event date + 24h, computable from `events.starts_at` without a stored column).
3. **Role reconciliation (§7.2 note)** — if "Event Co-ordinator" becomes a real distinct role rather than a Tenant Admin permission, it needs its own `role` enum value on `users` plus a join table for "which events can this coordinator manage" (currently assumed: any Tenant Admin manages all of the org's events).
4. **Recording (§10, flagged as future)** — not modeled here; would add a `recordings` table (`event_language_id`, `file_url`, `duration`, `status`) if pulled into scope.
