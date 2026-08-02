import { Router, type Request, type RequestHandler, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireTenantAdmin } from '../../middleware/requireTenantAdmin.js';
import * as eventsController from './events.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export const eventsRouter = Router();

eventsRouter.use(requireAuth, requireTenantAdmin);

eventsRouter.get('/', asyncHandler(eventsController.list));
eventsRouter.post('/', asyncHandler(eventsController.create));
eventsRouter.get('/:id', asyncHandler(eventsController.getById));
eventsRouter.post('/:id/end', asyncHandler(eventsController.endEvent));
