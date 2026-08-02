import type { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '../lib/supabase/adminClient.js';

/**
 * Confirms the caller is a tenant_admin by checking public.users directly
 * (not the JWT's advisory role claim — see middleware/auth.ts). Also admits a
 * Super Admin actively impersonating a Tenant Admin (X-Impersonate-Org-Id
 * header, carried on req.user.impersonatingOrganizationId by requireAuth) —
 * without this, a Super Admin's impersonation session would be blocked here
 * before ever reaching the tenant-scoped controller/service.
 */
export async function requireTenantAdmin(req: Request, res: Response, next: NextFunction) {
  const { data: profile, error } = await supabaseAdmin
    .from('users')
    .select('role')
    .eq('id', req.user!.id)
    .single();

  const isTenantAdmin = !error && profile?.role === 'tenant_admin';
  const isImpersonating = !error && profile?.role === 'super_admin' && !!req.user!.impersonatingOrganizationId;

  if (!isTenantAdmin && !isImpersonating) {
    res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Tenant Admin access required.' } });
    return;
  }

  next();
}
