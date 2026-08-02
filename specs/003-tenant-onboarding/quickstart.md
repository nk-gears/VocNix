# Quickstart: Tenant Onboarding & Organization Settings

## Prerequisites

- `002-platform-foundation-auth` and `001-org-management` already set up and running.
- A Tenant Admin account with an existing organization (sign up via `/signup`).

## Setup

```bash
cd api
npx supabase db push   # applies this feature's migration (contact_email, contact_phone, logo_url)
npm run dev

cd ../web
npm run dev
```

Log in at `http://localhost:5173/login` as a Tenant Admin; you land on `/dashboard`.

## Validation scenarios

1. **Usage dashboard (User Story 1, SC-001, SC-004)**
   - Confirm minutes-used/limit and active-events/limit render with a progress bar.
   - For an organization at ≥90% of its monthly minute limit, confirm the warning banner shows.
   - Confirm past events list with per-event minutes; an org with none shows an empty state.

2. **Trial → read-only lockout (User Story 2, SC-002)**
   - Manually set a test organization's `trial_ends_at` to a past date in Supabase, with
     `status` still `trial` and no active paid subscription.
   - Reload the dashboard; confirm `organizations.status` is now `read_only` and the dashboard
     shows the trial-ended message (not the suspended message).
   - Confirm existing dashboard data, event history, and settings remain viewable.
   - Extend the trial via `001-org-management`'s Super Admin flow; confirm status returns to
     `trial` and the lockout message disappears.

3. **Organization settings (User Story 3)**
   - Update the organization's name and contact email; confirm it persists and reflects
     immediately.
   - Confirm a read-only (lapsed-trial) organization can still save settings edits (only event
     creation is blocked, not admin self-service).

4. **Pro+ logo branding (User Story 4, SC-005)**
   - As a Basic/Trial org, confirm the logo setting shows an upgrade prompt, not an upload
     control.
   - Change the organization's plan to Pro via `001-org-management`, then upload a logo;
     confirm it saves and `logoUrl` is returned.
   - Downgrade the plan back below Pro; confirm the previously-set logo is still present
     (not deleted) but the upload control is locked again.

See `contracts/tenant-api.md` for exact request/response shapes and `data-model.md` for the
schema additions and the read-only derivation rule.
