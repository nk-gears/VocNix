-- 009-billing-subscription: offline voucher/redeem-code model.

create table redeem_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  plan text not null check (plan in ('basic', 'pro', 'enterprise')),
  duration_days integer not null check (duration_days > 0),
  amount numeric(10, 2) not null check (amount >= 0),
  status text not null default 'unused' check (status in ('unused', 'redeemed')),
  redeemed_by_organization_id uuid references organizations (id),
  redeemed_at timestamptz,
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);

alter table organizations add column cancel_at_period_end boolean not null default false;

-- Widen subscriptions.change_source to allow 'voucher_redemption' (research.md #1/#4).
-- Find and drop whatever the existing check constraint is actually named, rather
-- than assuming Postgres's default naming convention.
do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'subscriptions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%change_source%'
  loop
    execute format('alter table subscriptions drop constraint %I', con.conname);
  end loop;
end $$;

alter table subscriptions add constraint subscriptions_change_source_check
  check (change_source in ('self_service', 'super_admin_manual', 'voucher_redemption'));

-- RLS (research.md #2): split by operation since a code has no organization_id
-- until redeemed.
alter table redeem_codes enable row level security;

create policy redeem_codes_insert on redeem_codes
  for insert with check (is_super_admin());

create policy redeem_codes_select on redeem_codes
  for select using (
    status = 'unused' or redeemed_by_organization_id = current_org_id() or is_super_admin()
  );

create policy redeem_codes_update on redeem_codes
  for update
  using (status = 'unused' or is_super_admin())
  with check (redeemed_by_organization_id = current_org_id() or is_super_admin());
