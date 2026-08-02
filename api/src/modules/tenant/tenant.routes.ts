import { Router, type Request, type RequestHandler, type Response } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { requireTenantAdmin } from '../../middleware/requireTenantAdmin.js';
import * as tenantController from './tenant.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

export const tenantRouter = Router();

tenantRouter.use(requireAuth, requireTenantAdmin);

tenantRouter.get('/dashboard', asyncHandler(tenantController.getDashboard));
tenantRouter.get('/settings', asyncHandler(tenantController.getSettings));
tenantRouter.patch('/settings', asyncHandler(tenantController.updateSettings));
tenantRouter.post('/settings/logo', upload.single('logo'), asyncHandler(tenantController.uploadLogo));
