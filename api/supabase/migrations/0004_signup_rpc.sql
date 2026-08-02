-- Atomically creates an organization + its first Tenant Admin `users` row.
-- Called from api/src/modules/auth/auth.service.ts after the Supabase Auth
-- user already exists, so a failure here never leaves an orphaned org/user.
create or replace function signup_organization(
  p_user_id uuid,
  p_email text,
  p_admin_name text,
  p_organization_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org organizations;
  v_user users;
begin
  insert into organizations (name, status, trial_ends_at)
  values (p_organization_name, 'trial', now() + interval '3 days')
  returning * into v_org;

  insert into users (id, organization_id, role, name, email)
  values (p_user_id, v_org.id, 'tenant_admin', p_admin_name, p_email)
  returning * into v_user;

  return jsonb_build_object(
    'organization', jsonb_build_object(
      'id', v_org.id,
      'name', v_org.name,
      'status', v_org.status,
      'trialEndsAt', v_org.trial_ends_at
    ),
    'user', jsonb_build_object(
      'id', v_user.id,
      'email', v_user.email,
      'role', v_user.role
    )
  );
end;
$$;
