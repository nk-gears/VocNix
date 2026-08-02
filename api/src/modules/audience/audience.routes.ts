import { Router, type Request, type RequestHandler, type Response } from 'express';
import * as audienceController from './audience.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

// Fully public — no auth of any kind (constitution Principle II: audience
// members remain anonymous, access is purely the link token in the URL).
export const audienceRouter = Router();

audienceRouter.get('/room/:audienceLinkToken', asyncHandler(audienceController.getRoom));
audienceRouter.post('/room/:audienceLinkToken/token', asyncHandler(audienceController.mintListenerToken));
audienceRouter.get('/room/:audienceLinkToken/listener-count', asyncHandler(audienceController.getListenerCount));
