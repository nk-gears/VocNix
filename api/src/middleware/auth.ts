import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../config/env.js';

const jwks = createRemoteJWKSet(new URL(env.supabaseJwksUrl));

export interface AuthenticatedUser {
  id: string;
  role: 'super_admin' | 'tenant_admin';
  organizationId: string | null;
  accessToken: string;
  // 001-org-management: carries the X-Impersonate-Org-Id header verbatim,
  // whoever sends it. Not itself a security boundary — RLS
  // (current_org_id()/is_super_admin()) still governs every query. For an
  // actual Super Admin this lets tenant-scoped services (tenant/events/
  // billing) scope their organization lookup to the impersonated org, since
  // is_super_admin()'s RLS bypass alone doesn't narrow reads to just one org.
  // For anyone else the header is inert: RLS still restricts them to their
  // own current_org_id(), so an explicit filter on a different org simply
  // yields zero rows, not another tenant's data.
  impersonatingOrganizationId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Missing bearer token.' } });
    return;
  }

  const accessToken = header.slice('Bearer '.length);

  try {
    const { payload } = await jwtVerify(accessToken, jwks);
    // `user_role`/`organization_id` claims require a Supabase Auth "Custom
    // Access Token" hook populating them from `public.users`; until that hook
    // is configured, treat these as advisory only — RLS itself resolves the
    // caller's org/role independently via current_org_id()/is_super_admin(),
    // which query `public.users` directly from auth.uid(), not from the JWT.
    const impersonateHeader = req.headers['x-impersonate-org-id'];

    req.user = {
      id: String(payload.sub),
      role: (payload.user_role as AuthenticatedUser['role']) ?? 'tenant_admin',
      organizationId: (payload.organization_id as string | undefined) ?? null,
      accessToken,
      impersonatingOrganizationId: typeof impersonateHeader === 'string' ? impersonateHeader : null,
    };
    next();
  } catch {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Invalid or expired token.' } });
  }
}
