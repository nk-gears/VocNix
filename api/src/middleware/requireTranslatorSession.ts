import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      roomId?: string;
    }
  }
}

/**
 * Verifies the custom, non-Supabase session token issued by
 * POST /api/translator/login. Translators have no Supabase account
 * (constitution Principle II), so this is intentionally independent of
 * middleware/auth.ts's requireAuth.
 */
export function requireTranslatorSession(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Missing translator session token.' } });
    return;
  }

  try {
    const payload = jwt.verify(header.slice('Bearer '.length), env.translatorSessionSecret) as { roomId: string };
    req.roomId = payload.roomId;
    next();
  } catch {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Invalid or expired translator session.' } });
  }
}
