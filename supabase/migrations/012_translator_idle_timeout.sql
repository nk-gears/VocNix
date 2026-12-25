-- ====================================================================
-- VocNix Migration 012: Translator Session Idle Timeout Tracking
-- ====================================================================
-- Tracks last active heartbeat/audio stream time on translator_sessions
-- so abandoned broadcasts auto-stop to 'idle' after 5 minutes without
-- counting the idle duration toward organization usage minutes.

ALTER TABLE IF EXISTS public.translator_sessions
  ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ;

UPDATE public.translator_sessions
  SET last_heartbeat_at = COALESCE(last_heartbeat_at, started_at)
  WHERE last_heartbeat_at IS NULL;

CREATE INDEX IF NOT EXISTS translator_sessions_status_heartbeat_idx
  ON public.translator_sessions (status, last_heartbeat_at);

COMMENT ON COLUMN public.translator_sessions.last_heartbeat_at IS 'Last confirmed heartbeat/audio stream timestamp from the translator client';

NOTIFY pgrst, 'reload schema';
