import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

const UNLOCK_TTL_SECONDS = 12 * 60 * 60; // 12 hours

function getUnlockSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    'vocnix-production-jwt-hmac-secret-key-2026'
  );
}

export function getTranslatorEventCookieName(eventId: string): string {
  const safeId = (eventId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return `vocnix_trn_evt_${safeId}`;
}

function passwordFingerprint(expectedPassword: string): string {
  return createHash('sha256')
    .update(`vocnix-trn-pw:${expectedPassword}`)
    .digest('hex')
    .slice(0, 16);
}

function signPayload(payloadB64: string): string {
  return createHmac('sha256', getUnlockSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createTranslatorEventUnlockToken(
  eventId: string,
  expectedPassword: string
): { cookieName: string; token: string; maxAge: number } {
  const now = Date.now();
  const payload = {
    eventId,
    fp: passwordFingerprint(expectedPassword),
    iat: now,
    exp: now + UNLOCK_TTL_SECONDS * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return {
    cookieName: getTranslatorEventCookieName(eventId),
    token: `${payloadB64}.${sig}`,
    maxAge: UNLOCK_TTL_SECONDS,
  };
}

export function verifyTranslatorEventUnlockToken(
  token: string | undefined,
  eventId: string,
  expectedPassword: string
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payloadB64, providedSig] = parts;
  const expectedSig = signPayload(payloadB64);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (parsed.eventId !== eventId) return false;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return false;
    const expectedFp = passwordFingerprint(expectedPassword);
    const fpA = Buffer.from(String(parsed.fp || ''), 'utf8');
    const fpB = Buffer.from(expectedFp, 'utf8');
    return fpA.length === fpB.length && timingSafeEqual(fpA, fpB);
  } catch {
    return false;
  }
}

export function hasTranslatorEventUnlockFromRequest(
  req: NextRequest,
  eventId: string,
  expectedPassword: string
): boolean {
  const cookieVal = req.cookies.get(getTranslatorEventCookieName(eventId))?.value;
  return verifyTranslatorEventUnlockToken(cookieVal, eventId, expectedPassword);
}

export function hasTranslatorEventUnlockFromServerCookies(
  eventId: string,
  expectedPassword: string
): boolean {
  try {
    const cookieVal = cookies().get(getTranslatorEventCookieName(eventId))?.value;
    return verifyTranslatorEventUnlockToken(cookieVal, eventId, expectedPassword);
  } catch {
    return false;
  }
}
