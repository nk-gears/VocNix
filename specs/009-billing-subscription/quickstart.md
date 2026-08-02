# Quickstart: Billing & Subscription

## Prerequisites

- `001`-`003` already set up.
- A Tenant Admin account and a Super Admin account.

## Setup

```bash
cd api
npx supabase db push   # applies redeem_codes, organizations.cancel_at_period_end,
                        # widened subscriptions.change_source check
npm run dev

cd ../web
npm run dev
```

## Validation scenarios

1. **Generate + redeem a code (User Story 1, SC-001, SC-002)**
   - As Super Admin, generate a code for Pro, 30 days, $89.
   - As a Trial-status Tenant Admin, redeem it; confirm plan becomes Pro, status becomes
     Active, and limits update immediately.
   - Attempt to redeem the same code again (same or different org); confirm
     `409 ALREADY_REDEEMED`.
   - Attempt an unrecognized code; confirm `404 INVALID_CODE`.
   - Attempt redemption on a Suspended organization (`001-org-management`); confirm rejection.

2. **View billing (User Story 2)**
   - Confirm `GET /api/billing/me` shows the current plan, renewal date, and the redemption in
     invoice history.
   - Confirm a fresh Trial org with no redemptions shows an empty invoice history, not an error.

3. **Won't-renew lapse (User Story 3, SC-004)**
   - Mark an active org as won't-renew; confirm full access continues.
   - Manually set that org's `subscriptions.current_period_end` to the past (test-only DB edit);
     reload the dashboard; confirm status becomes `cancelled` and access is now read-only.
   - Redeem a new valid code on that org; confirm `cancel_at_period_end` clears and status
     returns to `active`.

4. **Revenue summary (User Story 4, SC-005)**
   - Redeem 2-3 codes across different test organizations/plans.
   - Confirm `GET /api/billing/revenue-summary`'s total matches the sum of redeemed amounts,
     broken down by plan.

5. **Concurrency (FR-011, SC-002)**
   - Fire two simultaneous `POST /api/billing/redeem` requests with the same valid code (e.g.
     via two parallel curl processes); confirm exactly one succeeds and the other gets
     `409 ALREADY_REDEEMED`.

See `contracts/billing-api.md` for exact request/response shapes and `data-model.md` for the
schema additions and state transitions.
