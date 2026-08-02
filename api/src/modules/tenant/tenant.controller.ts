import type { Request, Response } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import * as tenantService from './tenant.service.js';

function accessToken(req: Request): string {
  return req.user!.accessToken;
}

function organizationId(req: Request): string | null {
  return req.user!.impersonatingOrganizationId;
}

export async function getDashboard(req: Request, res: Response) {
  const result = await tenantService.getDashboard(accessToken(req), organizationId(req));
  res.status(200).json(result);
}

export async function getSettings(req: Request, res: Response) {
  const result = await tenantService.getSettings(accessToken(req), organizationId(req));
  res.status(200).json(result);
}

export async function updateSettings(req: Request, res: Response) {
  const { name, contactEmail, contactPhone } = req.body;
  const result = await tenantService.updateSettings(
    accessToken(req),
    { name, contactEmail, contactPhone },
    organizationId(req),
  );
  res.status(200).json(result);
}

export async function uploadLogo(req: Request, res: Response) {
  if (!req.file) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'A "logo" file is required.');
  }
  const result = await tenantService.uploadLogo(
    accessToken(req),
    {
      mimetype: req.file.mimetype,
      size: req.file.size,
      buffer: req.file.buffer,
    },
    organizationId(req),
  );
  res.status(200).json(result);
}
