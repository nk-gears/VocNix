import { Router, type Request, type RequestHandler, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireSuperAdmin } from '../../middleware/requireSuperAdmin.js';
import * as organizationsController from './organizations.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export const organizationsRouter = Router();

organizationsRouter.use(requireAuth, requireSuperAdmin);

organizationsRouter.get('/', asyncHandler(organizationsController.list));
organizationsRouter.post('/impersonate/end', asyncHandler(organizationsController.endImpersonation));
organizationsRouter.get('/:id', asyncHandler(organizationsController.getById));
organizationsRouter.post('/:id/suspend', asyncHandler(organizationsController.suspend));
organizationsRouter.post('/:id/reactivate', asyncHandler(organizationsController.reactivate));
organizationsRouter.post('/:id/change-plan', asyncHandler(organizationsController.changePlan));
organizationsRouter.post('/:id/extend-trial', asyncHandler(organizationsController.extendTrial));
organizationsRouter.post('/:id/impersonate', asyncHandler(organizationsController.impersonate));
organizationsRouter.post('/:id/events/:eventId/pause', asyncHandler(organizationsController.pauseEvent));
organizationsRouter.post('/:id/events/:eventId/unpause', asyncHandler(organizationsController.unpauseEvent));
organizationsRouter.post('/:id/livekit-config', asyncHandler(organizationsController.setLiveKitConfig));
organizationsRouter.post('/:id/events/:eventId/livekit-config', asyncHandler(organizationsController.setEventLiveKitConfig));
