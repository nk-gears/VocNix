# Quickstart: Organization Management for Admin Role

## Prerequisites

- `002-platform-foundation-auth` fully set up (migrations pushed, `api/` + `web/` running).
- A Super Admin account (see that module's quickstart for out-of-band provisioning).
- At least one Tenant Admin-created organization to manage (sign up via `/signup`).

## Setup

```bash
cd api
npx supabase db push   # applies this feature's migration (suspended_prior_status, change_source)
npm run dev

cd ../web
npm run dev
```

Log in at `http://localhost:5173/login` as the Super Admin, then navigate to
`/super-admin/organizations`.

## Validation scenarios

1. **List + search/filter (User Story 1, SC-001)**
   - Open the Organizations list; confirm every organization shows name, plan, status, minutes
     used/limit, active events/limit.
   - Type a partial org name into search; confirm the list filters live.
   - Apply a status filter (e.g. "Trial"); confirm only matching orgs remain.

2. **Detail view (User Story 2)**
   - Click into an organization; confirm plan/renewal, usage, event history, and org info
     (contact, signup date, segment, billing status, support ticket count) all render.
   - Pick an organization with no events yet; confirm an explicit empty state, not a blank table
     or error.

3. **Suspend/reactivate (User Story 3, SC-002, SC-004)**
   - Suspend an active organization; confirm the confirmation step warns about ending live
     broadcasts before you confirm.
   - Confirm status becomes Suspended in both list and detail views.
   - Reactivate; confirm status returns to its prior value (Active/Trial/Read-only as
     applicable).
   - Attempt to suspend an already-suspended org; confirm a clear no-op response, not a second
     state transition or error.

4. **Plan change / trial extension (User Story 4)**
   - Change an org's plan from Basic to Pro; confirm its limits update immediately.
   - Extend a Trial org's `trial_ends_at`; confirm the new date reflects and status stays Trial.
   - Extend the trial of a Read-only (lapsed) org; confirm it returns to Trial with full
     functionality restored.
   - Attempt "Extend Trial" on an Active org; confirm it's rejected with a clear message
     (FR-008).

5. **Impersonation (User Story 5, SC-003)**
   - Start impersonation on an organization; confirm the view scopes to only that org's data.
   - Perform any action while impersonating; confirm it's attributable to the Super Admin (check
     `admin_action_log`), not indistinguishable from the org's real Tenant Admin.
   - End impersonation; confirm you're back in the Super Admin view and no further action can be
     taken as that Tenant Admin without starting a new session.

6. **Access control (FR-013, SC-005)**
   - Attempt any of the above as a Tenant Admin's session (not Super Admin); confirm every
     `/api/organizations/*` route responds `403 FORBIDDEN`.

See `contracts/organizations-api.md` for exact request/response shapes and `data-model.md` for
the schema additions this feature introduces.
