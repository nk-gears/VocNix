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

### `users`
Login accounts — **only** Super Admin and Tenant Admin per §7.1 (Translators and Audience never get a platform account; they use links/passwords).
| Column | Notes |
|---|---|
| `organization_id` | nullable — `null` for `super_admin` role, required for `tenant_admin` |
| `role` | `super_admin` \| `tenant_admin` |

### `subscriptions`
Billing plan history for an org (current + past). Snapshots the plan limits at the time so historical invoices stay meaningful even if plan pricing changes later.

### `invoices`
Maps to §8 "Download past invoices". One row per billing cycle charge.

### `events`
One row per event (§8 Event Management). `only_assigned_translator_can_broadcast` is the toggle from the technical notes (§7.2) — if true, only the translator in `translator_assignments` can authenticate into that room, not just anyone with the password.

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

### `listener_snapshots`
Periodic sampling of concurrent listener count per room, for the "live listener count" UI (§5, §8) and dashboard charts — not a durable audience log, just enough for the live/near-live graph.

### `usage_ledger`
The source of truth for "minutes used this month vs. plan limit" (§8 Usage Dashboard) and the 90%-warning / hard-stop behavior (§8, and open question §14.2 on overage billing). One row per billing-relevant chunk of translated minutes, tagged with `billing_period` for fast monthly rollups.

---

## Open questions this schema surfaces (tie back to §14 Open Decisions)

1. **Overage billing (§14.2)** — if overages get billed per-minute instead of hard-stopping, `usage_ledger` needs a `billable` / `overage_rate` flag, and `invoices` needs a line-items table rather than a flat `amount`.
2. **Link expiry (§14.3)** — if audience link expiry becomes configurable per event, add `audience_link_expires_at` to `event_languages` (currently implied as event date + 24h, computable from `events.starts_at` without a stored column).
3. **Role reconciliation (§7.2 note)** — if "Event Co-ordinator" becomes a real distinct role rather than a Tenant Admin permission, it needs its own `role` enum value on `users` plus a join table for "which events can this coordinator manage" (currently assumed: any Tenant Admin manages all of the org's events).
4. **Recording (§10, flagged as future)** — not modeled here; would add a `recordings` table (`event_language_id`, `file_url`, `duration`, `status`) if pulled into scope.
