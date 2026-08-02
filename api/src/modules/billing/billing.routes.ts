import { Router, type Request, type RequestHandler, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireSuperAdmin } from '../../middleware/requireSuperAdmin.js';
import { requireTenantAdmin } from '../../middleware/requireTenantAdmin.js';
import * as billingController from './billing.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export const billingRouter = Router();

billingRouter.use(requireAuth);

// Tenant Admin routes
billingRouter.get('/me', requireTenantAdmin, asyncHandler(billingController.getMe));
billingRouter.post('/redeem', requireTenantAdmin, asyncHandler(billingController.redeem));
billingRouter.post('/cancel-at-period-end', requireTenantAdmin, asyncHandler(billingController.setCancelAtPeriodEnd));

// Super Admin routes
billingRouter.post('/codes', requireSuperAdmin, asyncHandler(billingController.generateCode));
billingRouter.get('/revenue-summary', requireSuperAdmin, asyncHandler(billingController.getRevenueSummary));
