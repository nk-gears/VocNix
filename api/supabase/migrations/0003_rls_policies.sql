-- Enable RLS on every tenant-scoped table. A table with RLS enabled and no
-- policy denies all access by default (constitution Principle IV: fail closed).

alter table organizations enable row level security;
alter table users enable row level security;
alter table subscriptions enable row level security;
alter table invoices enable row level security;
alter table events enable row level security;
alter table event_languages enable row level security;
alter table translators enable row level security;
alter table translator_assignments enable row level security;
alter table broadcast_sessions enable row level security;
alter table listener_snapshots enable row level security;
alter table usage_ledger enable row level security;
alter table admin_action_log enable row level security;

-- organizations: direct organization_id (its own id)
create policy org_isolation on organizations
  for all using (id = current_org_id() or is_super_admin());

-- users: caller sees their own row, plus rows in their own org; Super Admin sees all
create policy users_isolation on users
  for all using (
    id = auth.uid() or organization_id = current_org_id() or is_super_admin()
  );

-- Direct organization_id tables
create policy subscriptions_isolation on subscriptions
  for all using (organization_id = current_org_id() or is_super_admin());

create policy invoices_isolation on invoices
  for all using (organization_id = current_org_id() or is_super_admin());

create policy events_isolation on events
  for all using (organization_id = current_org_id() or is_super_admin());

create policy translators_isolation on translators
  for all using (organization_id = current_org_id() or is_super_admin());

create policy usage_ledger_isolation on usage_ledger
  for all using (organization_id = current_org_id() or is_super_admin());

-- Join-based tables: tenancy resolved via events.organization_id
create policy event_languages_isolation on event_languages
  for all using (
    is_super_admin() or exists (
      select 1 from events e
      where e.id = event_languages.event_id and e.organization_id = current_org_id()
    )
  );

create policy translator_assignments_isolation on translator_assignments
  for all using (
    is_super_admin() or exists (
      select 1 from event_languages el
      join events e on e.id = el.event_id
      where el.id = translator_assignments.event_language_id and e.organization_id = current_org_id()
    )
  );

create policy broadcast_sessions_isolation on broadcast_sessions
  for all using (
    is_super_admin() or exists (
      select 1 from event_languages el
      join events e on e.id = el.event_id
      where el.id = broadcast_sessions.event_language_id and e.organization_id = current_org_id()
    )
  );

create policy listener_snapshots_isolation on listener_snapshots
  for all using (
    is_super_admin() or exists (
      select 1 from event_languages el
      join events e on e.id = el.event_id
      where el.id = listener_snapshots.event_language_id and e.organization_id = current_org_id()
    )
  );

-- admin_action_log: only Super Admin may read the audit trail; every row is
-- written server-side via the service-role client (adminActionLogger middleware)
create policy admin_action_log_read on admin_action_log
  for select using (is_super_admin());
