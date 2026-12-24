-- Migration 009: Add Always Free unrestricted subscription plan
-- Organizations mapped to 'always-free' have zero event, duration, listener, translator, language, or quota restrictions.

INSERT INTO plans (id, name, slug, max_events, max_concurrent_rooms, monthly_minute_quota, price_cents)
VALUES (
  '00000000-0000-0000-0000-000000000105',
  'Always Free Plan',
  'always-free',
  0,
  0,
  0,
  0
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  max_events = 0,
  max_concurrent_rooms = 0,
  monthly_minute_quota = 0,
  price_cents = 0;
