import type { Request, Response } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import * as translatorService from './translator.service.js';

function roomId(req: Request): string {
  const id = req.roomId;
  if (!id) throw new HttpError(401, 'UNAUTHENTICATED', 'Missing translator session.');
  return id;
}

export async function login(req: Request, res: Response) {
  const { translatorLinkToken, password, email } = req.body;
  if (!translatorLinkToken || !password) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"translatorLinkToken" and "password" are required.');
  }
  const result = await translatorService.login({ translatorLinkToken, password, email });
  res.status(200).json(result);
}

export async function getSession(req: Request, res: Response) {
  const result = await translatorService.getSession(roomId(req));
  res.status(200).json(result);
}

export async function livekitToken(req: Request, res: Response) {
  const result = await translatorService.livekitToken(roomId(req));
  res.status(200).json(result);
}

export async function start(req: Request, res: Response) {
  const result = await translatorService.start(roomId(req));
  res.status(200).json(result);
}

export async function pause(req: Request, res: Response) {
  const result = await translatorService.pause(roomId(req));
  res.status(200).json(result);
}

export async function resume(req: Request, res: Response) {
  const result = await translatorService.resume(roomId(req));
  res.status(200).json(result);
}

export async function end(req: Request, res: Response) {
  const result = await translatorService.end(roomId(req));
  res.status(200).json(result);
}

export async function heartbeat(req: Request, res: Response) {
  const result = await translatorService.heartbeat(roomId(req));
  res.status(200).json(result);
}
