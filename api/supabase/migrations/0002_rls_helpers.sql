-- Helper functions used by every RLS policy below (data-model.md: "Access Policy Boundary")
create or replace function current_org_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select organization_id from users where id = auth.uid();
$$;

create or replace function is_super_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from users where id = auth.uid() and role = 'super_admin'
  );
$$;
