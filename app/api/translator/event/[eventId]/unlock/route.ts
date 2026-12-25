import { NextRequest, NextResponse } from 'next/server';
import {
  Repository,
  resolveEventTranslatorPassword,
  verifyEventTranslatorPassword,
} from '@/lib/db/repository';
import {
  createTranslatorEventUnlockToken,
  getTranslatorEventCookieName,
} from '@/lib/auth/translator-access';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

function isHttpsRequest(req: NextRequest): boolean {
  const forwardedProto = req.headers.get('x-forwarded-proto');
  const host = req.headers.get('host') || '';
  return (
    forwardedProto === 'https' ||
    (process.env.NODE_ENV === 'production' &&
      !host.includes('localhost') &&
      !host.includes('127.0.0.1'))
  );
}

export async function POST(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  try {
    const eventId = params?.eventId?.trim();
    if (!eventId) {
      return NextResponse.json(
        { success: false, error: 'Event ID is required.' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const body = await req.json().catch(() => ({}));
    const providedPassword =
      typeof body?.password === 'string' ? body.password.trim() : '';

    if (!providedPassword) {
      return NextResponse.json(
        { success: false, error: 'Please enter the event translator password.' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const event = await Repository.getEventById(eventId);
    if (!event) {
      return NextResponse.json(
        { success: false, error: 'Event not found.' },
        { status: 404, headers: NO_CACHE_HEADERS }
      );
    }

    if (event.status === 'ended' || event.status === 'expired') {
      return NextResponse.json(
        {
          success: false,
          error: `This event has ${event.status}. Translator access is closed.`,
        },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    const expectedPassword = resolveEventTranslatorPassword(event);
    if (!verifyEventTranslatorPassword(expectedPassword, providedPassword)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Incorrect translator password for this event. Please verify with your event organizer.',
        },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }

    // Password verified — return language rooms with their translator entry links
    const channels = (event.languages || []).map((lang) => {
      const room = (event.rooms || []).find((r) => r.event_language_id === lang.id);
      return {
        id: lang.id,
        languageName: lang.language_name,
        languageCode: lang.language_code,
        roomStatus: room?.status || 'idle',
        href: room?.secure_room_token ? `/translator/room/${room.secure_room_token}` : null,
      };
    }).filter((c) => Boolean(c.href));

    const { cookieName, token, maxAge } = createTranslatorEventUnlockToken(
      event.id,
      expectedPassword
    );

    const response = NextResponse.json(
      {
        success: true,
        channels,
      },
      { headers: NO_CACHE_HEADERS }
    );

    response.cookies.set(cookieName, token, {
      httpOnly: true,
      secure: isHttpsRequest(req),
      sameSite: 'lax',
      path: '/',
      maxAge,
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to verify translator password.' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  const eventId = params?.eventId?.trim() || '';
  const response = NextResponse.json(
    { success: true, message: 'Translator session locked.' },
    { headers: NO_CACHE_HEADERS }
  );
  if (eventId) {
    response.cookies.set(getTranslatorEventCookieName(eventId), '', {
      httpOnly: true,
      secure: isHttpsRequest(req),
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  }
  return response;
}
