import { createClient } from '@supabase/supabase-js';
import { env } from '../../config/env.js';

/**
 * Service-role client. Bypasses RLS — use only for operations this module
 * explicitly owns (e.g. the atomic signup RPC), never as a general-purpose
 * query client for tenant-scoped data (constitution Principle IV).
 */
export const supabaseAdmin = createClient(env.supabaseUrl, env.supabaseSecretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
