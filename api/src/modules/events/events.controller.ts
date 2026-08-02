import type { Request, Response } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import * as eventsService from './events.service.js';

function accessToken(req: Request): string {
  return req.user!.accessToken;
}

function organizationId(req: Request): string | null {
  return req.user!.impersonatingOrganizationId;
}

function eventId(req: Request): string {
  const id = req.params.id;
  if (!id) throw new HttpError(422, 'VALIDATION_ERROR', 'Event id is required.');
  return id;
}

export async function list(req: Request, res: Response) {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const result = await eventsService.list(accessToken(req), status, organizationId(req));
  res.status(200).json(result);
}

export async function getById(req: Request, res: Response) {
  const result = await eventsService.getById(accessToken(req), eventId(req), organizationId(req));
  res.status(200).json(result);
}

export async function create(req: Request, res: Response) {
  const { title, startsAt, location, defaultSpeakerLanguage, targetLanguages, onlyAssignedTranslatorCanBroadcast } = req.body;
  const result = await eventsService.create(
    accessToken(req),
    req.user!.id,
    {
      title,
      startsAt,
      location,
      defaultSpeakerLanguage,
      targetLanguages,
      onlyAssignedTranslatorCanBroadcast,
    },
    organizationId(req),
  );
  res.status(201).json(result);
}

export async function endEvent(req: Request, res: Response) {
  const result = await eventsService.endEvent(accessToken(req), eventId(req), organizationId(req));
  res.status(200).json(result);
}
