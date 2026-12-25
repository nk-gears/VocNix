import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth/session';
import { Repository } from '@/lib/db/repository';
import { getLiveKitConfig } from '@/lib/livekit/tokenService';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || session.role !== 'super_admin') {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required' },
        { status: 403 }
      );
    }

    const configs = await Repository.getLiveKitConfigs();
    const envCfg = getLiveKitConfig();
    const orgs = await Repository.getAllOrganizations();

    const eventLists = await Promise.all(
      orgs.map(async (org) => {
        const events = await Repository.getEvents(org.id);
        return events.map((ev) => ({
          id: ev.id,
          title: ev.title,
          status: ev.status,
          organizationId: org.id,
          organizationName: org.name,
          organizationLiveKitConfigId: org.livekit_config_id ?? null,
          livekit_config_id: ev.livekit_config_id ?? null,
        }));
      })
    );

    return NextResponse.json(
      {
        success: true,
        configs,
        events: eventLists.flat(),
        envFallback: {
          configured: envCfg.isConfigured,
          url: envCfg.url || null,
        },
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to load LiveKit configurations' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || session.role !== 'super_admin') {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { name, url, apiKey, apiSecret, isDefault } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ success: false, error: 'Server name is required.' }, { status: 400 });
    }
    if (!url || !/^wss?:\/\//i.test(String(url).trim())) {
      return NextResponse.json(
        { success: false, error: 'URL must be a valid ws:// or wss:// LiveKit server endpoint.' },
        { status: 400 }
      );
    }
    if (!apiKey || !String(apiKey).trim()) {
      return NextResponse.json({ success: false, error: 'API key is required.' }, { status: 400 });
    }
    if (!apiSecret || !String(apiSecret).trim()) {
      return NextResponse.json({ success: false, error: 'API secret is required.' }, { status: 400 });
    }

    const config = await Repository.createLiveKitConfig({
      name: String(name),
      url: String(url),
      apiKey: String(apiKey),
      apiSecret: String(apiSecret),
      isDefault: Boolean(isDefault),
    });

    return NextResponse.json(
      {
        success: true,
        config,
        message: `LiveKit server "${config.name}" added successfully.`,
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to create LiveKit configuration' },
      { status: 500 }
    );
  }
}
