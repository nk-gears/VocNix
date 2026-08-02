import { createClient } from '@supabase/supabase-js';
import { env } from '../../config/env.js';

/**
 * Fresh, unshared client for password sign-in. Never reuse `supabaseAdmin`
 * for `auth.signInWithPassword` — that call mutates the calling client's
 * in-memory session to the signed-in user's JWT, silently downgrading a
 * shared service-role singleton to that user's (non-bypassing) role for
 * every subsequent request that reuses it.
 */
export function createAnonClient() {
  return createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
