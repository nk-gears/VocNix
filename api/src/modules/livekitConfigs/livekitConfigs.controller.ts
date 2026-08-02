import type { Request, Response } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import * as livekitConfigsService from './livekitConfigs.service.js';

function accessToken(req: Request): string {
  return req.user!.accessToken;
}

function configId(req: Request): string {
  const id = req.params.id;
  if (!id) throw new HttpError(422, 'VALIDATION_ERROR', 'Config id is required.');
  return id;
}

export async function list(req: Request, res: Response) {
  const result = await livekitConfigsService.list(accessToken(req));
  res.status(200).json(result);
}

export async function create(req: Request, res: Response) {
  const { name, url, apiKey, apiSecret } = req.body;
  const result = await livekitConfigsService.create(accessToken(req), { name, url, apiKey, apiSecret });
  res.status(201).json(result);
}

export async function update(req: Request, res: Response) {
  const { name, url, apiKey, apiSecret } = req.body;
  const result = await livekitConfigsService.update(accessToken(req), configId(req), { name, url, apiKey, apiSecret });
  res.status(200).json(result);
}

export async function setDefault(req: Request, res: Response) {
  const result = await livekitConfigsService.setDefault(accessToken(req), configId(req));
  res.status(200).json(result);
}

export async function remove(req: Request, res: Response) {
  const result = await livekitConfigsService.remove(accessToken(req), configId(req));
  res.status(200).json(result);
}
