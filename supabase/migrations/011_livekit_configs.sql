-- ====================================================================
-- VocNix Migration 011: Super Admin LiveKit Server Configuration Management
-- ====================================================================
-- Schema only: no LiveKit API keys or secrets are hardcoded here.
-- When no row exists in livekit_configs, VocNix continues to fall back
-- cleanly to LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET env vars.

CREATE TABLE IF NOT EXISTS public.livekit_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  api_key TEXT NOT NULL,
  api_secret TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Allow at most one default LiveKit server at a time.
-- Application code rejects deleting the active default while it is selected.
CREATE UNIQUE INDEX IF NOT EXISTS livekit_configs_single_default_idx
  ON public.livekit_configs (is_default)
  WHERE is_default;

-- Enable RLS with no anon/authenticated policies so secrets are accessible
-- exclusively by VocNix server APIs using the Supabase service_role key.
ALTER TABLE public.livekit_configs ENABLE ROW LEVEL SECURITY;

-- Optional per-organization and per-event LiveKit server overrides.
ALTER TABLE IF EXISTS public.organizations
  ADD COLUMN IF NOT EXISTS livekit_config_id UUID REFERENCES public.livekit_configs (id) ON DELETE SET NULL;

ALTER TABLE IF EXISTS public.events
  ADD COLUMN IF NOT EXISTS livekit_config_id UUID REFERENCES public.livekit_configs (id) ON DELETE SET NULL;

COMMENT ON TABLE public.livekit_configs IS 'Super Admin-managed self-hosted/cloud LiveKit server endpoints';
COMMENT ON COLUMN public.organizations.livekit_config_id IS 'Optional default LiveKit server config for this organization';
COMMENT ON COLUMN public.events.livekit_config_id IS 'Optional LiveKit server config override for this event';

NOTIFY pgrst, 'reload schema';
