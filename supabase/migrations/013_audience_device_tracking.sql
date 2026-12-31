-- ====================================================================
-- VocNix Migration 013: Audience Device/Location Tracking & Heartbeat
-- ====================================================================
-- Adds nullable columns to audience_sessions so VocNix can track unique
-- listener metadata (IP, edge location, device type/model, browser, OS)
-- and evict stale Supabase sessions accurately using last_heartbeat_at.

ALTER TABLE IF EXISTS public.audience_sessions
  ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ip_address TEXT,
  ADD COLUMN IF NOT EXISTS location TEXT,
  ADD COLUMN IF NOT EXISTS device_type TEXT,
  ADD COLUMN IF NOT EXISTS device_model TEXT,
  ADD COLUMN IF NOT EXISTS browser_name TEXT,
  ADD COLUMN IF NOT EXISTS os_name TEXT;

UPDATE public.audience_sessions
  SET last_heartbeat_at = COALESCE(last_heartbeat_at, joined_at)
  WHERE last_heartbeat_at IS NULL;

CREATE INDEX IF NOT EXISTS audience_sessions_room_active_hb_idx
  ON public.audience_sessions (translation_room_id, left_at, last_heartbeat_at);

COMMENT ON COLUMN public.audience_sessions.last_heartbeat_at IS 'Last confirmed heartbeat from the audience client for stale eviction';
COMMENT ON COLUMN public.audience_sessions.ip_address IS 'Client IP extracted from x-forwarded-for / x-real-ip';
COMMENT ON COLUMN public.audience_sessions.location IS 'City/Region/Country derived from Vercel Edge Geo headers';
COMMENT ON COLUMN public.audience_sessions.device_type IS 'mobile | tablet | desktop | unknown';
COMMENT ON COLUMN public.audience_sessions.device_model IS 'Best-effort device/phone model parsed from User-Agent / Client Hints';
COMMENT ON COLUMN public.audience_sessions.browser_name IS 'Parsed browser or in-app webview name';
COMMENT ON COLUMN public.audience_sessions.os_name IS 'Parsed operating system name and version';

NOTIFY pgrst, 'reload schema';
