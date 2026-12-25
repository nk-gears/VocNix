import { NextRequest, NextResponse } from 'next/server';
import { Repository } from '@/lib/db/repository';

export const dynamic = 'force-dynamic';

const EDGE_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10',
};

const ERROR_NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function GET(
  req: NextRequest,
  { params }: { params: { roomId: string } }
) {
  try {
    const { roomId } = params;
    if (!roomId) {
      return NextResponse.json({ success: false, error: 'Room ID required' }, { status: 400 });
    }

    await Repository.expireStaleTranslatorSessions([roomId]);
    const count = await Repository.getActiveListenerCount(roomId);
    const room = await Repository.getRoomById(roomId);
    if (room) {
      room.active_listener_count = count;
    }

    return NextResponse.json(
      {
        success: true,
        roomId,
        listenerCount: count,
        status: room?.status || 'idle',
        room,
      },
      { headers: EDGE_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: ERROR_NO_CACHE_HEADERS }
    );
  }
}
