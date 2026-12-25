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

    const { id } = params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Config ID is required' }, { status: 400 });
    }

    const body = await req.json();
    if (body.action === 'set_default') {
      const updated = await Repository.setDefaultLiveKitConfig(id);
      if (!updated) {
        return NextResponse.json({ success: false, error: 'LiveKit configuration not found' }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        config: updated,
        message: `"${updated.name}" is now the default LiveKit server.`,
      });
    }

    const { name, url, apiKey, apiSecret } = body;
    if (url !== undefined && !/^wss?:\/\//i.test(String(url).trim())) {
      return NextResponse.json(
        { success: false, error: 'URL must be a valid ws:// or wss:// LiveKit server endpoint.' },
        { status: 400 }
      );
    }

    const updated = await Repository.updateLiveKitConfig(id, {
      ...(name !== undefined ? { name: String(name) } : {}),
      ...(url !== undefined ? { url: String(url) } : {}),
      ...(apiKey !== undefined ? { apiKey: String(apiKey) } : {}),
      ...(apiSecret !== undefined && String(apiSecret).trim() ? { apiSecret: String(apiSecret) } : {}),
    });

    if (!updated) {
      return NextResponse.json({ success: false, error: 'LiveKit configuration not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      config: updated,
      message: `LiveKit server "${updated.name}" updated.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to update LiveKit configuration' },
      { status: 500 }
    );
  }
}

export async function DELETE(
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

    const { id } = params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Config ID is required' }, { status: 400 });
    }

    const result = await Repository.deleteLiveKitConfig(id);
    if (!result.deleted) {
      const status = result.code === 'IS_DEFAULT' ? 409 : 404;
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to delete configuration' },
        { status }
      );
    }

    return NextResponse.json({ success: true, message: 'LiveKit configuration deleted.' });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to delete LiveKit configuration' },
      { status: 500 }
    );
  }
}
