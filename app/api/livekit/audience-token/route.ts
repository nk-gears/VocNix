import { NextRequest, NextResponse } from 'next/server';
import { Repository } from '@/lib/db/repository';
import { createAudienceToken } from '@/lib/livekit/tokenService';
import { extractAudienceClientMetadata } from '@/lib/utils/device-info';
import { randomBytes } from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { eventToken, roomId, sessionKey, languageCode } = body;

    if (!eventToken || !roomId) {
      return NextResponse.json(
        { success: false, error: 'Event token and room ID are required' },
        { status: 400 }
      );
    }

    // 1. Verify Event
    const event = await Repository.getEventByPublicToken(eventToken);
    if (!event) {
      return NextResponse.json(
        { success: false, error: 'Event not found or invalid access link' },
        { status: 404 }
      );
    }

    if (event.status === 'ended' || event.status === 'expired') {
      return NextResponse.json(
        { success: false, error: `This event has ${event.status}. Listening is closed.` },
        { status: 403 }
      );
    }

    // 2. Strict Server-Side Language Lock Enforcement
    const lockCookieName = `vocnix_audience_lock_${eventToken}`;
    const lockedRoomId = req.cookies.get(lockCookieName)?.value;

    const isExplicitLanguageRequest = Boolean(
      languageCode && (event.languages || []).some(
        (l) => l.language_code.toLowerCase() === languageCode.toLowerCase()
      )
    );

    if (lockedRoomId && lockedRoomId !== roomId && !isExplicitLanguageRequest) {
      const lockedRoom = event.rooms.find(r => r.id === lockedRoomId);
      const lockedLang = event.languages.find(l => l.id === lockedRoom?.event_language_id);
      return NextResponse.json(
        {
          success: false,
          error: `Language access restricted. Your session is locked to ${lockedLang?.language_name || 'your initially selected language'}. Language switching is not permitted.`,
          lockedRoomId,
          lockedLanguageName: lockedLang?.language_name,
        },
        { status: 403 }
      );
    }

    // 3. Verify Room belongs to Event
    const room = event.rooms.find(r => r.id === roomId);
    if (!room) {
      return NextResponse.json(
        { success: false, error: 'Translation room not found for this event' },
        { status: 404 }
      );
    }

    const language = event.languages.find(l => l.id === room.event_language_id);

    if (languageCode && language?.language_code.toLowerCase() !== languageCode.toLowerCase()) {
      return NextResponse.json(
        { success: false, error: 'Language parameter does not match the target translation channel' },
        { status: 400 }
      );
    }

    // 4. Resolve effective LiveKit server config (event -> org -> platform default -> .env)
    const livekitConfig = await Repository.resolveEffectiveLiveKitConfig({
      eventId: event.id,
      organizationId: event.organization_id,
      eventLiveKitConfigId: event.livekit_config_id ?? null,
      orgLiveKitConfigId: event.organization?.livekit_config_id ?? null,
      skipDbLookup: true,
    });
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

    // 4b. Enforce audience capacity limit based on active subscription plan (bypassed for Always Free / unlimited plans)
    const plan = await Repository.getOrganizationPlan(event.organization_id);
    const isUnlimited = Boolean(
      plan?.is_unlimited ||
      plan?.isUnlimited ||
      plan?.slug === 'always-free' ||
      plan?.slug === 'always_free' ||
      plan?.max_listeners === 0
    );
    if (!isUnlimited) {
      const maxListeners = plan.max_listeners || 50;
      const currentEventListeners = await Repository.getActiveEventListeners(event.id);
      if (currentEventListeners >= maxListeners) {
        return NextResponse.json(
          {
            success: false,
            error: `Audience limit reached (${maxListeners} listeners allowed on ${plan.name}). Contact host or upgrade subscription.`,
          },
          { status: 403 }
        );
      }
    }

    // 5. Resolve persistent listener identity (client key -> HttpOnly cookie -> random)
    const cookieAudId = req.cookies.get('vocnix_aud_id')?.value?.trim();
    const providedKey = typeof sessionKey === 'string' ? sessionKey.trim().slice(0, 80) : '';
    const clientSessionKey = providedKey || cookieAudId || `aud_${randomBytes(12).toString('hex')}`;
    const listenerIdentity = `listener_${clientSessionKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16)}`;

    const token = await createAudienceToken({
      roomName: room.livekit_room_name,
      listenerIdentity,
      configOverride: livekitConfig,
    });

    // 6. Extract client metadata (zero external calls) and register unique audience join
    const clientMeta = extractAudienceClientMetadata(req);
    const currentListeners = await Repository.registerAudienceJoin(room.id, clientSessionKey, {
      ip: clientMeta.ip,
      location: clientMeta.location,
      ua: clientMeta.userAgent,
      deviceType: clientMeta.deviceType,
      deviceModel: clientMeta.deviceModel,
      browserName: clientMeta.browserName,
      osName: clientMeta.osName,
    });

    const response = NextResponse.json({
      success: true,
      token,
      wsUrl: livekitConfig.url,
      sessionKey: clientSessionKey,
      room: {
        id: room.id,
        livekitRoomName: room.livekit_room_name,
        status: room.status,
        languageName: language?.language_name || 'Translation',
        languageCode: language?.language_code || 'xx',
        listeners: currentListeners,
        useMono: event.use_mono !== false && (event as any).useMono !== false,
      },
    });

    // 7. Lock session to this room & persist unique listener cookie via secure HTTP cookies
    const forwardedProto = req.headers.get('x-forwarded-proto');
    const host = req.headers.get('host') || '';
    const isHttps = forwardedProto === 'https' || (process.env.NODE_ENV === 'production' && !host.includes('localhost') && !host.includes('127.0.0.1'));

    response.cookies.set(lockCookieName, room.id, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60, // 24 hours lock
    });

    response.cookies.set('vocnix_aud_id', clientSessionKey, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60, // 30 days unique listener identity
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error while generating audience token' },
      { status: 500 }
    );
  }
}
