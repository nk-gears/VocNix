import type { Request, Response } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import * as roomsService from './rooms.service.js';

function accessToken(req: Request): string {
  return req.user!.accessToken;
}

function requiredParam(req: Request, name: 'eventId' | 'roomId'): string {
  const value = req.params[name];
  if (!value) throw new HttpError(422, 'VALIDATION_ERROR', `"${name}" is required.`);
  return value;
}

export async function list(req: Request, res: Response) {
  const result = await roomsService.list(accessToken(req), requiredParam(req, 'eventId'));
  res.status(200).json(result);
}

export async function regenerateAudienceLink(req: Request, res: Response) {
  const result = await roomsService.regenerateAudienceLink(accessToken(req), requiredParam(req, 'roomId'));
  res.status(200).json(result);
}

export async function resetTranslatorPassword(req: Request, res: Response) {
  const result = await roomsService.resetTranslatorPassword(accessToken(req), requiredParam(req, 'roomId'));
  res.status(200).json(result);
}

export async function assignTranslator(req: Request, res: Response) {
  const { name, email } = req.body;
  const result = await roomsService.assignTranslator(accessToken(req), requiredParam(req, 'roomId'), { name, email });
  res.status(200).json(result);
}
