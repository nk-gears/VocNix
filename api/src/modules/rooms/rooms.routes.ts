import { Router, type Request, type RequestHandler, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireTenantAdmin } from '../../middleware/requireTenantAdmin.js';
import * as roomsController from './rooms.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export const roomsRouter = Router();

roomsRouter.use(requireAuth, requireTenantAdmin);

roomsRouter.get('/:eventId', asyncHandler(roomsController.list));
roomsRouter.post('/:roomId/regenerate-audience-link', asyncHandler(roomsController.regenerateAudienceLink));
roomsRouter.post('/:roomId/reset-translator-password', asyncHandler(roomsController.resetTranslatorPassword));
roomsRouter.post('/:roomId/assign-translator', asyncHandler(roomsController.assignTranslator));
