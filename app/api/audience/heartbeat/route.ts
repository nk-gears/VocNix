import { NextRequest, NextResponse } from 'next/server';
import { Repository } from '@/lib/db/repository';
import { extractAudienceClientMetadata } from '@/lib/utils/device-info';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      try {
        const text = await req.text();
        if (text) body = JSON.parse(text);
      } catch {}
    }

    const { roomId, sessionKey } = body;
    const resolvedSessionKey =
      (typeof sessionKey === 'string' && sessionKey.trim()) ||
      req.cookies.get('vocnix_aud_id')?.value?.trim() ||
      '';

    if (!roomId || !resolvedSessionKey) {
      return NextResponse.json(
        { success: false, error: 'roomId and sessionKey required' },
        { status: 400 }
      );
    }

    const clientMeta = extractAudienceClientMetadata(req);
    const updatedListeners = await Repository.registerAudienceHeartbeat(roomId, resolvedSessionKey, {
      ip: clientMeta.ip,
      location: clientMeta.location,
      ua: clientMeta.userAgent,
      deviceType: clientMeta.deviceType,
      deviceModel: clientMeta.deviceModel,
      browserName: clientMeta.browserName,
      osName: clientMeta.osName,
    });
    return NextResponse.json({
      success: true,
      listeners: updatedListeners,
      listenerCount: updatedListeners,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
