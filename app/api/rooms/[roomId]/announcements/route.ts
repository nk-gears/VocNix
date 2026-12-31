import { NextRequest, NextResponse } from 'next/server';
import {
  Repository,
  resolveEventTranslatorPassword,
  verifyEventTranslatorPassword,
} from '@/lib/db/repository';
import { getSessionFromRequest } from '@/lib/auth/session';
import { hasTranslatorEventUnlockFromRequest } from '@/lib/auth/translator-access';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

export async function GET(
  req: NextRequest,
  { params }: { params: { roomId: string } | Promise<{ roomId: string }> }
) {
  try {
    const resolvedParams = await Promise.resolve(params);
    const { roomId } = resolvedParams;
    if (!roomId) {
      return NextResponse.json({ success: false, error: 'Room ID required' }, { status: 400 });
    }

    const announcements = await Repository.getRoomAnnouncements(roomId, 50);

    return NextResponse.json(
      {
        success: true,
        roomId,
        announcements,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { roomId: string } | Promise<{ roomId: string }> }
) {
  try {
    const resolvedParams = await Promise.resolve(params);
    const { roomId } = resolvedParams;
    if (!roomId) {
      return NextResponse.json({ success: false, error: 'Room ID required' }, { status: 400 });
    }

    const body = await req.json();
    const { id, message, senderName, languageCode } = body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return NextResponse.json(
        { success: false, error: 'Announcement message cannot be empty' },
        { status: 400 }
      );
    }

    // Preserve safe client-generated announcement ID so DataChannel and DB records match
    const safeId =
      typeof id === 'string' && /^[a-zA-Z0-9_-]{4,100}$/.test(id.trim())
        ? id.trim()
        : undefined;

    // Limit message to 500 characters
    const trimmedMessage = message.trim().slice(0, 500);

    const announcement = await Repository.createRoomAnnouncement({
      id: safeId,
      roomId,
      senderName: senderName || 'Translator',
      languageCode: languageCode || undefined,
      message: trimmedMessage,
    });

    return NextResponse.json(
      {
        success: true,
        announcement,
      },
      { status: 201, headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { roomId: string } | Promise<{ roomId: string }> }
) {
  try {
    const resolvedParams = await Promise.resolve(params);
    const { roomId } = resolvedParams;
    if (!roomId) {
      return NextResponse.json(
        { success: false, error: 'Room ID required' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const body = await req.json().catch(() => ({}));
    const secureRoomToken =
      typeof body?.secureRoomToken === 'string' ? body.secureRoomToken.trim() : '';
    const providedPassword =
      typeof body?.translatorPassword === 'string'
        ? body.translatorPassword.trim()
        : typeof body?.password === 'string'
        ? body.password.trim()
        : '';

    // Authorize strictly as super_admin, owning org admin, or verified translator for this exact room
    let authorized = false;
    const authSession = await getSessionFromRequest(req);
    if (authSession?.role === 'super_admin') {
      authorized = true;
    } else if (authSession?.role === 'admin') {
      const targetRoom = await Repository.getRoomById(roomId);
      const targetEvent = targetRoom ? await Repository.getEventById(targetRoom.event_id) : null;
      if (targetEvent) {
        const adminOrg = await Repository.getOrganizationForAdmin(authSession.userId, authSession.email);
        if (
          adminOrg?.id === targetEvent.organization_id ||
          authSession.organizationId === targetEvent.organization_id
        ) {
          authorized = true;
        }
      }
    }

    if (!authorized && secureRoomToken) {
      const roomDetails = await Repository.getRoomBySecureToken(secureRoomToken);
      if (roomDetails && roomDetails.room.id === roomId) {
        const expectedPassword = resolveEventTranslatorPassword(roomDetails.event);
        const hasUnlockCookie = hasTranslatorEventUnlockFromRequest(
          req,
          roomDetails.event.id,
          expectedPassword
        );
        if (
          hasUnlockCookie ||
          (providedPassword && verifyEventTranslatorPassword(expectedPassword, providedPassword))
        ) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: translator or organizer access required to reset announcements.' },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    await Repository.clearRoomAnnouncements(roomId);

    return NextResponse.json(
      { success: true, roomId, cleared: true },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to reset announcements' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
