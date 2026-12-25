import { NextRequest, NextResponse } from 'next/server';
import { Repository } from '@/lib/db/repository';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const { code, name } = body;
    if (!code || !name || !String(code).trim() || !String(name).trim()) {
      return NextResponse.json(
        { success: false, error: 'Language code and name are required.' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const result = await Repository.addEventLanguage(params.id, {
      code: String(code),
      name: String(name),
    });
    const { language, ...room } = result;
    return NextResponse.json(
      { success: true, room, language },
      { status: 201, headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    const status =
      err?.code === 'DUPLICATE_LANGUAGE'
        ? 409
        : err?.code === 'VALIDATION_ERROR'
        ? 400
        : 500;
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to add language.' },
      { status, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const languageId = searchParams.get('languageId');
    if (!languageId) {
      return NextResponse.json(
        { success: false, error: 'languageId is required' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const deleted = await Repository.removeEventLanguage(params.id, languageId);
    return NextResponse.json({ success: deleted }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to remove language.' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
