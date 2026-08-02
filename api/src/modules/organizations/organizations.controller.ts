import type { Request, Response } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import * as organizationsService from './organizations.service.js';

function accessToken(req: Request): string {
  return req.user!.accessToken;
}

function orgId(req: Request): string {
  const id = req.params.id;
  if (!id) throw new HttpError(422, 'VALIDATION_ERROR', 'Organization id is required.');
  return id;
}

function eventId(req: Request): string {
  const id = req.params.eventId;
  if (!id) throw new HttpError(422, 'VALIDATION_ERROR', 'Event id is required.');
  return id;
}

export async function list(req: Request, res: Response) {
  const { search, status, plan, limit, offset } = req.query;
  const result = await organizationsService.list(accessToken(req), {
    search: typeof search === 'string' ? search : undefined,
    status: typeof status === 'string' ? status : undefined,
    plan: typeof plan === 'string' ? plan : undefined,
    limit: limit ? Number(limit) : undefined,
    offset: offset ? Number(offset) : undefined,
  });
  res.status(200).json(result);
}

export async function getById(req: Request, res: Response) {
  const result = await organizationsService.getById(accessToken(req), orgId(req));
  res.status(200).json(result);
}

export async function suspend(req: Request, res: Response) {
  const result = await organizationsService.suspend(accessToken(req), req.user!.id, orgId(req));
  res.status(200).json(result);
}

export async function reactivate(req: Request, res: Response) {
  const result = await organizationsService.reactivate(accessToken(req), req.user!.id, orgId(req));
  res.status(200).json(result);
}

export async function changePlan(req: Request, res: Response) {
  const { plan } = req.body;
  if (!['basic', 'pro', 'enterprise'].includes(plan)) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"plan" must be basic, pro, or enterprise.');
  }
  const result = await organizationsService.changePlan(accessToken(req), req.user!.id, orgId(req), plan);
  res.status(200).json(result);
}

export async function extendTrial(req: Request, res: Response) {
  const { trialEndsAt } = req.body;
  if (typeof trialEndsAt !== 'string' || Number.isNaN(Date.parse(trialEndsAt))) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"trialEndsAt" must be a valid date string.');
  }
  const result = await organizationsService.extendTrial(accessToken(req), req.user!.id, orgId(req), trialEndsAt);
  res.status(200).json(result);
}

export async function impersonate(req: Request, res: Response) {
  const result = await organizationsService.impersonate(req.user!.id, orgId(req));
  res.status(200).json(result);
}

export async function endImpersonation(req: Request, res: Response) {
  const organizationId = (req.headers['x-impersonate-org-id'] as string | undefined) ?? null;
  const result = await organizationsService.endImpersonation(req.user!.id, organizationId);
  res.status(200).json(result);
}

export async function pauseEvent(req: Request, res: Response) {
  const result = await organizationsService.pauseEvent(accessToken(req), req.user!.id, eventId(req));
  res.status(200).json(result);
}

export async function unpauseEvent(req: Request, res: Response) {
  const result = await organizationsService.unpauseEvent(accessToken(req), req.user!.id, eventId(req));
  res.status(200).json(result);
}

function livekitConfigId(req: Request): string | null {
  const { livekitConfigId } = req.body;
  if (livekitConfigId !== null && typeof livekitConfigId !== 'string') {
    throw new HttpError(422, 'VALIDATION_ERROR', '"livekitConfigId" must be a string or null.');
  }
  return livekitConfigId;
}

export async function setLiveKitConfig(req: Request, res: Response) {
  const result = await organizationsService.setOrganizationLiveKitConfig(
    accessToken(req),
    req.user!.id,
    orgId(req),
    livekitConfigId(req),
  );
  res.status(200).json(result);
}

export async function setEventLiveKitConfig(req: Request, res: Response) {
  const result = await organizationsService.setEventLiveKitConfig(
    accessToken(req),
    req.user!.id,
    eventId(req),
    livekitConfigId(req),
  );
  res.status(200).json(result);
}
