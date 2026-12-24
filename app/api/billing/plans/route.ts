import { NextRequest, NextResponse } from 'next/server';
import { Repository } from '@/lib/db/repository';
import { resolveRequestOrganization } from '@/lib/auth/organization-context';
import { getSessionFromRequest } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const plans = await Repository.getPlans();
    return NextResponse.json({ success: true, plans });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { planSlug } = body;
    if (!planSlug) {
      return NextResponse.json({ success: false, error: 'planSlug is required' }, { status: 400 });
    }

    const normalizedSlug = String(planSlug).trim().toLowerCase();
    if (
      normalizedSlug === 'always-free' ||
      normalizedSlug === 'always_free' ||
      normalizedSlug === 'plan-always-free'
    ) {
      const session = await getSessionFromRequest(req);
      if (!session || session.role !== 'super_admin') {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Only Super Admins can assign the Always Free plan.' },
          { status: 403 }
        );
      }
    }

    const org = await resolveRequestOrganization(req);
    const result = await Repository.upgradeSubscription(org.id, planSlug);
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
