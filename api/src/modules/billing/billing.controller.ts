import type { Request, Response } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import * as billingService from './billing.service.js';

function accessToken(req: Request): string {
  return req.user!.accessToken;
}

function organizationId(req: Request): string | null {
  return req.user!.impersonatingOrganizationId;
}

export async function getMe(req: Request, res: Response) {
  const result = await billingService.getMe(accessToken(req), organizationId(req));
  res.status(200).json(result);
}

export async function redeem(req: Request, res: Response) {
  const { code } = req.body;
  const result = await billingService.redeem(accessToken(req), code, organizationId(req));
  res.status(200).json(result);
}

export async function setCancelAtPeriodEnd(req: Request, res: Response) {
  const { cancel } = req.body;
  if (typeof cancel !== 'boolean') {
    throw new HttpError(422, 'VALIDATION_ERROR', '"cancel" must be a boolean.');
  }
  const result = await billingService.setCancelAtPeriodEnd(accessToken(req), cancel, organizationId(req));
  res.status(200).json(result);
}

export async function generateCode(req: Request, res: Response) {
  const { plan, durationDays, amount } = req.body;
  const result = await billingService.generateCode(accessToken(req), req.user!.id, { plan, durationDays, amount });
  res.status(201).json(result);
}

export async function getRevenueSummary(req: Request, res: Response) {
  const result = await billingService.getRevenueSummary(accessToken(req));
  res.status(200).json(result);
}
