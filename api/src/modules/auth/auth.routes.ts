import { Router, type Request, type RequestHandler, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import * as authController from './auth.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export const authRouter = Router();

authRouter.post('/signup', asyncHandler(authController.signup));
authRouter.post('/login', asyncHandler(authController.login));
authRouter.get('/me', requireAuth, asyncHandler(authController.me));
