import type { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '../lib/supabase/adminClient.js';

/**
 * Confirms the caller is a super_admin by checking public.users directly
 * (not the JWT's advisory role claim — see middleware/auth.ts), then 403s
 * before any route body runs (FR-013).
 */
export async function requireSuperAdmin(req: Request, res: Response, next: NextFunction) {
  const { data: profile, error } = await supabaseAdmin
    .from('users')
    .select('role')
    .eq('id', req.user!.id)
    .single();

  if (error || profile?.role !== 'super_admin') {
    res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Super Admin access required.' } });
    return;
  }

  next();
}
