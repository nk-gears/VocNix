import { supabaseAdmin } from '../../lib/supabase/adminClient.js';
import { createAnonClient } from '../../lib/supabase/anonClient.js';
import { HttpError } from '../../middleware/errorHandler.js';

export interface SignupInput {
  organizationName: string;
  email: string;
  password: string;
  adminName: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

/**
 * Creates the Supabase Auth user, then atomically creates the `organizations`
 * + `public.users` rows via the `signup_organization` RPC (see
 * supabase/migrations/0004_signup_rpc.sql) so a failure partway never leaves
 * an orphaned auth user, organization, or users row.
 */
export async function signup(input: SignupInput) {
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
  });

  if (authError) {
    if (authError.status === 422 || /already registered/i.test(authError.message)) {
      throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
    }
    throw new HttpError(422, 'VALIDATION_ERROR', authError.message);
  }

  const authUserId = authData.user.id;

  const { data, error } = await supabaseAdmin.rpc('signup_organization', {
    p_user_id: authUserId,
    p_email: input.email,
    p_admin_name: input.adminName,
    p_organization_name: input.organizationName,
  });

  if (error) {
    // Roll back the orphaned auth user since the transactional RPC failed.
    await supabaseAdmin.auth.admin.deleteUser(authUserId);
    throw new HttpError(422, 'VALIDATION_ERROR', error.message);
  }

  const { data: signInData, error: signInError } = await createAnonClient().auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (signInError || !signInData.session) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Account created but sign-in failed.');
  }

  return {
    ...(data as { organization: unknown; user: unknown }),
    session: {
      accessToken: signInData.session.access_token,
      refreshToken: signInData.session.refresh_token,
    },
  };
}

export async function login(input: LoginInput) {
  const { data, error } = await createAnonClient().auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (error || !data.session) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('users')
    .select('id, role, organization_id, email')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  return {
    user: {
      id: profile.id,
      email: profile.email,
      role: profile.role,
      organizationId: profile.organization_id,
    },
    session: {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
    },
  };
}
