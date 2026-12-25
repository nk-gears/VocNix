import { NextRequest, NextResponse } from 'next/server';
import { Repository } from '@/lib/db/repository';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const event = await Repository.getEventById(params.id);
    if (!event) {
      return NextResponse.json({ success: false, error: 'Event not found' }, { status: 404, headers: NO_CACHE_HEADERS });
    }
    return NextResponse.json({ success: true, event }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const rawPass =
      typeof body.translator_password === 'string'
        ? body.translator_password.trim()
        : typeof body.translatorPassword === 'string'
        ? body.translatorPassword.trim()
        : undefined;
    if (rawPass !== undefined && rawPass.length > 0 && rawPass.length < 4) {
      return NextResponse.json(
        { success: false, error: 'Translator password must be at least 4 characters (or leave blank to revert to default).' },
        { status: 400 }
      );
    }
    const updated = await Repository.editEvent(params.id, body);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Event not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, event: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await Repository.deleteEvent(params.id);
    return NextResponse.json({ success: true, message: 'Event deleted successfully from database' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
