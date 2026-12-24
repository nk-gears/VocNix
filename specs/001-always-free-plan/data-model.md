# Data Model: Always Free Subscription Plan

## Entity: `Plan` (`lib/types/database.ts` / `public.plans`)

- **New Canonical Plan**:
  - `id`: `'plan-always-free'`
  - `slug`: `'always-free'` (aliases accepted: `'plan-always-free'`, `'always_free'`)
  - `name`: `'Always Free Plan'`
  - `billing_period`: `'lifetime'`
  - `price_cents`: `0`, `price_inr`: `0`, `price_label`: `'Always Free'`
  - `max_events`: `0` (0 = unlimited)
  - `max_concurrent_rooms`: `0` (0 = unlimited)
  - `monthly_minute_quota`: `0` (0 = unlimited)
  - `duration_hours`: `0`, `duration_label`: `'Unlimited (No Restrictions)'`
  - `max_event_duration_minutes`: `0` (0 = unlimited)
  - `max_listeners`: `0` (0 = unlimited)
  - `max_translators`: `0` (0 = unlimited)
  - `max_languages`: `0` (0 = unlimited)
  - `events_per_day_label`: `'Unlimited events'`

## Derived Payload Extensions

- `getOrganizationUsage()` & `getDashboardStats()`:
  - `isUnlimited: boolean` (`true` when plan is `always-free`)
  - `isLimitExceeded: boolean` (always `false` when `isUnlimited === true`)
- `getAllOrganizationsForAdmin()`:
  - `isUnlimited: boolean` (`true` when plan is `always-free`)
