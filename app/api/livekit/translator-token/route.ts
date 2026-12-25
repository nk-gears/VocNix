import { NextRequest, NextResponse } from 'next/server';
import { Repository, resolveEventTranslatorPassword, verifyEventTranslatorPassword } from '@/lib/db/repository';
import { createTranslatorToken } from '@/lib/livekit/tokenService';
import { getSessionFromRequest } from '@/lib/auth/session';
import { hasTranslatorEventUnlockFromRequest } from '@/lib/auth/translator-access';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { secureRoomToken, translatorName, translatorPassword, password } = body;
    const providedPassword =
      typeof translatorPassword === 'string'
        ? translatorPassword.trim()
        : typeof password === 'string'
        ? password.trim()
        : '';

    if (!secureRoomToken) {
      return NextResponse.json(
        { success: false, error: 'Secure room token is required' },
        { status: 400 }
      );
    }

    // 1. Verify token & room existence
    const roomDetails = await Repository.getRoomBySecureToken(secureRoomToken);
    if (!roomDetails) {
      return NextResponse.json(
        { success: false, error: 'Invalid or revoked translator room token' },
        { status: 404 }
      );
    }

    const { room, event, language, organization } = roomDetails;

    // 2. Validate event lifecycle
    if (event.status === 'ended' || event.status === 'expired') {
      return NextResponse.json(
        { success: false, error: `This event has ${event.status}. Broadcasting is closed.` },
        { status: 403 }
      );
    }

    // 2b. Verify event-specific translator password for anonymous access
    // Authenticated Super Admins or Organization Admins belonging to this event's org may bypass
    const authSession = await getSessionFromRequest(req);
    let isAuthorizedOrgHost = false;
    if (authSession?.role === 'super_admin') {
      isAuthorizedOrgHost = true;
    } else if (authSession?.role === 'admin') {
      const adminOrg = await Repository.getOrganizationForAdmin(authSession.userId, authSession.email);
      if (adminOrg?.id === event.organization_id || authSession.organizationId === event.organization_id) {
        isAuthorizedOrgHost = true;
      }
    }

    if (!isAuthorizedOrgHost) {
      const expectedPassword = resolveEventTranslatorPassword(event);
      const hasEventUnlockCookie = hasTranslatorEventUnlockFromRequest(req, event.id, expectedPassword);
      if (
        !hasEventUnlockCookie &&
        (!providedPassword || !verifyEventTranslatorPassword(expectedPassword, providedPassword))
      ) {
        return NextResponse.json(
          {
            success: false,
            requiresPassword: true,
            invalidPassword: Boolean(providedPassword),
            error: providedPassword
              ? 'Incorrect translator password for this event. Please verify with your event organizer.'
              : 'This event requires a translator password to join the broadcast booth.',
            roomPreview: {
              eventTitle: event.title,
              languageName: language.language_name,
              languageCode: language.language_code,
              livekitRoomName: room.livekit_room_name,
              useMono: event.use_mono !== false && (event as any).useMono !== false,
              organization: organization
                ? {
                    id: organization.id,
                    name: organization.name,
                    logo_url: organization.logo_url,
                  }
                : null,
            },
          },
          { status: 401 }
        );
      }
    }

    // 3 & 4. Check usage limits and resolve LiveKit server config in parallel (no redundant DB lookups)
    const [usage, livekitConfig] = await Promise.all([
      Repository.getOrganizationUsage(event.organization_id),
      Repository.resolveEffectiveLiveKitConfig({
        eventId: event.id,
        organizationId: event.organization_id,
        eventLiveKitConfigId: event.livekit_config_id ?? null,
        orgLiveKitConfigId: organization?.livekit_config_id ?? null,
        skipDbLookup: true,
      }),
    ]);
    if (usage.isLimitExceeded) {
      return NextResponse.json(
        {
          success: false,
          error: `Organization broadcast limit reached (${usage.usedMinutes} of ${usage.quotaMinutes} minutes used). Please upgrade plan to continue.`,
        },
        { status: 403 }
      );
    }
    if (!livekitConfig.isConfigured) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Audio server is not configured on the backend. Please verify your LiveKit server settings.',
        },
        { status: 503 }
      );
    }

    // 5. Start authoritative translator session in database
    const session = await Repository.startTranslatorSession(room.id);

    // 6. Generate secure, short-lived LiveKit token with publishing rights
    const identity = `translator_${session.id.slice(0, 8)}`;
    const name = translatorName?.trim() || `Translator (${language.language_name})`;
    const livekitToken = await createTranslatorToken({
      roomName: room.livekit_room_name,
      translatorIdentity: identity,
      translatorName: name,
      configOverride: livekitConfig,
    });

    return NextResponse.json({
      success: true,
      token: livekitToken,
      wsUrl: livekitConfig.url,
      sessionId: session.id,
      room: {
        id: room.id,
        livekitRoomName: room.livekit_room_name,
        languageName: language.language_name,
        languageCode: language.language_code,
        eventTitle: event.title,
        eventId: event.id,
        eventPublicToken: event.public_access_token,
        startedAt: session.started_at,
        useMono: event.use_mono !== false && (event as any).useMono !== false,
        organization: organization ? {
          id: organization.id,
          name: organization.name,
          logo_url: organization.logo_url,
        } : null,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error while generating translator token' },
      { status: 500 }
    );
  }
}
