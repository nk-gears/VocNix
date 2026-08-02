import type { Request, Response } from 'express';
import { supabaseAdmin } from '../../lib/supabase/adminClient.js';
import { HttpError } from '../../middleware/errorHandler.js';
import * as authService from './auth.service.js';

function assertString(value: unknown, field: string, minLength = 1): string {
  if (typeof value !== 'string' || value.trim().length < minLength) {
    throw new HttpError(422, 'VALIDATION_ERROR', `"${field}" is required.`);
  }
  return value;
}

export async function signup(req: Request, res: Response) {
  const organizationName = assertString(req.body.organizationName, 'organizationName');
  const adminName = assertString(req.body.adminName, 'adminName');
  const email = assertString(req.body.email, 'email');
  const password = assertString(req.body.password, 'password', 8);

  const result = await authService.signup({ organizationName, adminName, email, password });
  res.status(201).json(result);
}

export async function login(req: Request, res: Response) {
  const email = assertString(req.body.email, 'email');
  const password = assertString(req.body.password, 'password');

  const result = await authService.login({ email, password });
  res.status(200).json(result);
}

export async function me(req: Request, res: Response) {
  const { data: profile, error } = await supabaseAdmin
    .from('users')
    .select('id, email, role, organization_id')
    .eq('id', req.user!.id)
    .single();

  if (error || !profile) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'User not found.');
  }

  res.status(200).json({
    user: {
      id: profile.id,
      email: profile.email,
      role: profile.role,
      organizationId: profile.organization_id,
    },
  });
}
