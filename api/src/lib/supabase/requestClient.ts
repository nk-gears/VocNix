import { createClient } from '@supabase/supabase-js';
import { env } from '../../config/env.js';

/**
 * Per-request client scoped to the caller's own JWT, so Postgres RLS — not
 * application code — is the tenant boundary for any data access made with it
 * (constitution Principle IV).
 */
export function createRequestClient(accessToken: string) {
  return createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
}
