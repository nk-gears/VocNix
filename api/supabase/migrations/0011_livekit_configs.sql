-- 011-livekit-config-management: Super Admin-managed LiveKit server configs,
-- replacing the single .env LIVEKIT_* triple. Schema only — the initial
-- default row is seeded out-of-band from .env, not hardcoded here, so no
-- secret value is ever committed to a migration file.

create table livekit_configs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null,
  api_key text not null,
  api_secret text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most one default at a time; application code enforces "at least one"
-- (reject deleting the current default) since that can't be a constraint.
create unique index livekit_configs_single_default_idx on livekit_configs (is_default) where is_default;

alter table livekit_configs enable row level security;

-- Super-Admin-only end to end, same trust boundary as admin_action_log.
create policy livekit_configs_super_admin_only on livekit_configs
  for all using (is_super_admin()) with check (is_super_admin());

alter table organizations add column livekit_config_id uuid references livekit_configs (id) on delete set null;
alter table events add column livekit_config_id uuid references livekit_configs (id) on delete set null;
