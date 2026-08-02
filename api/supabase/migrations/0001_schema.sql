-- VocNix initial schema, per docs/DB-SCHEMA.md
create extension if not exists "pgcrypto";

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  segment text,
  plan text not null default 'basic',
  status text not null default 'trial' check (status in ('trial', 'active', 'read_only', 'suspended', 'cancelled')),
  trial_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table users (
  id uuid primary key references auth.users (id) on delete cascade,
  organization_id uuid references organizations (id) on delete cascade,
  role text not null check (role in ('super_admin', 'tenant_admin')),
  name text not null,
  email text not null unique,
  created_at timestamptz not null default now(),
  constraint tenant_admin_requires_org check (
    (role = 'tenant_admin' and organization_id is not null) or
    (role = 'super_admin' and organization_id is null)
  )
);

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  plan text not null,
  status text not null,
  minutes_limit integer not null,
  event_limit integer not null,
  language_limit integer not null,
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  created_at timestamptz not null default now()
);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  subscription_id uuid references subscriptions (id) on delete set null,
  amount numeric(10, 2) not null,
  status text not null,
  issued_at timestamptz not null default now(),
  pdf_url text
);

create table events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  created_by uuid not null references users (id),
  title text not null,
  location text,
  starts_at timestamptz not null,
  status text not null default 'upcoming',
  default_speaker_language text,
  only_assigned_translator_can_broadcast boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table event_languages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  language_code text not null,
  translator_link_token text unique not null,
  translator_password_hash text not null,
  audience_link_token text unique not null,
  status text not null default 'inactive',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table translators (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  name text not null,
  email text not null,
  created_at timestamptz not null default now()
);

create table translator_assignments (
  id uuid primary key default gen_random_uuid(),
  event_language_id uuid not null unique references event_languages (id) on delete cascade,
  translator_id uuid not null references translators (id),
  invited_at timestamptz not null default now(),
  accepted_at timestamptz
);

create table broadcast_sessions (
  id uuid primary key default gen_random_uuid(),
  event_language_id uuid not null references event_languages (id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  paused_seconds integer not null default 0,
  minutes_translated numeric(10, 2) not null default 0
);

create table listener_snapshots (
  id uuid primary key default gen_random_uuid(),
  event_language_id uuid not null references event_languages (id) on delete cascade,
  listener_count integer not null default 0,
  captured_at timestamptz not null default now()
);

create table usage_ledger (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  event_id uuid references events (id) on delete set null,
  event_language_id uuid references event_languages (id) on delete set null,
  minutes numeric(10, 2) not null,
  billing_period text not null,
  recorded_at timestamptz not null default now()
);

-- Added by 002-platform-foundation-auth (data-model.md): logs Super Admin
-- cross-tenant actions distinguishably from an organization's own activity.
create table admin_action_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references users (id),
  organization_id uuid references organizations (id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);
