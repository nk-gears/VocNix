import { Router, type Request, type RequestHandler, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireSuperAdmin } from '../../middleware/requireSuperAdmin.js';
import * as livekitConfigsController from './livekitConfigs.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export const livekitConfigsRouter = Router();

livekitConfigsRouter.use(requireAuth, requireSuperAdmin);

livekitConfigsRouter.get('/', asyncHandler(livekitConfigsController.list));
livekitConfigsRouter.post('/', asyncHandler(livekitConfigsController.create));
livekitConfigsRouter.patch('/:id', asyncHandler(livekitConfigsController.update));
livekitConfigsRouter.post('/:id/set-default', asyncHandler(livekitConfigsController.setDefault));
livekitConfigsRouter.delete('/:id', asyncHandler(livekitConfigsController.remove));
