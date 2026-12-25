import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth/session';
import { Repository } from '@/lib/db/repository';

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || session.role !== 'super_admin') {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const rawCfgId = body.livekit_config_id !== undefined ? body.livekit_config_id : body.livekitConfigId;
    const normalizedCfgId = typeof rawCfgId === 'string' && rawCfgId.trim() ? rawCfgId.trim() : null;

    if (normalizedCfgId) {
      const exists = await Repository.getLiveKitConfigById(normalizedCfgId);
      if (!exists) {
        return NextResponse.json(
          { success: false, error: 'Selected LiveKit configuration does not exist.' },
          { status: 404 }
        );
      }
    }

    const updated = await Repository.editEvent(params.id, {
      livekit_config_id: normalizedCfgId,
      livekitConfigId: normalizedCfgId,
    });

    if (!updated) {
      return NextResponse.json({ success: false, error: 'Event not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      event: updated,
      message: normalizedCfgId
        ? 'Event routed to selected LiveKit server.'
        : 'Event reset to inherit organization / platform default LiveKit server.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to update event LiveKit routing' },
      { status: 500 }
    );
  }
}
