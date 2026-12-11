import { NextRequest, NextResponse } from 'next/server';
import { requireMembership } from '@/lib/auth/auth-guards';
import { listTeamTestimonies } from '@/db/queries/testimony';

/** Testimonies the caller's teammates wrote for the org (?tenantId=), with bill context. */
export async function GET(request: NextRequest) {
  try {
    const tenantId = request.nextUrl.searchParams.get('tenantId');
    if (!tenantId) return NextResponse.json({ error: 'tenantId is required' }, { status: 400 });
    const { user, orgRole } = await requireMembership.fromRequest(request, tenantId);
    const items = await listTeamTestimonies(user.id, { tenantId, orgRole });
    return NextResponse.json(items, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in team testimonies GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
