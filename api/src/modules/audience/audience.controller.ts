import type { Request, Response } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import * as audienceService from './audience.service.js';

function token(req: Request): string {
  const t = req.params.audienceLinkToken;
  if (!t) throw new HttpError(422, 'VALIDATION_ERROR', 'Audience link token is required.');
  return t;
}

export async function getRoom(req: Request, res: Response) {
  const result = await audienceService.getRoom(token(req));
  res.status(200).json(result);
}

export async function mintListenerToken(req: Request, res: Response) {
  const { listenerId } = req.body;
  const result = await audienceService.mintListenerToken(token(req), listenerId);
  res.status(200).json(result);
}

export async function getListenerCount(req: Request, res: Response) {
  const result = await audienceService.getListenerCount(token(req));
  res.status(200).json(result);
}
