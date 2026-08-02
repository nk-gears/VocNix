import { Router, type Request, type RequestHandler, type Response } from 'express';
import { requireTranslatorSession } from '../../middleware/requireTranslatorSession.js';
import * as translatorController from './translator.controller.js';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export const translatorRouter = Router();

// No requireAuth here — translators have no Supabase account (constitution
// Principle II). Only /login is public; everything else needs the custom
// translator session token verified by requireTranslatorSession.
translatorRouter.post('/login', asyncHandler(translatorController.login));
translatorRouter.get('/session', requireTranslatorSession, asyncHandler(translatorController.getSession));
translatorRouter.post('/livekit-token', requireTranslatorSession, asyncHandler(translatorController.livekitToken));
translatorRouter.post('/start', requireTranslatorSession, asyncHandler(translatorController.start));
translatorRouter.post('/pause', requireTranslatorSession, asyncHandler(translatorController.pause));
translatorRouter.post('/resume', requireTranslatorSession, asyncHandler(translatorController.resume));
translatorRouter.post('/end', requireTranslatorSession, asyncHandler(translatorController.end));
translatorRouter.post('/heartbeat', requireTranslatorSession, asyncHandler(translatorController.heartbeat));
