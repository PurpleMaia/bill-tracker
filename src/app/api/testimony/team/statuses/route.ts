import { NextRequest, NextResponse } from 'next/server';
import { requireMembership } from '@/lib/auth/auth-guards';
import { getTeamTestimonyStatuses } from '@/db/queries/testimony';

/** Per bill, which teammates wrote or submitted testimony for the org (?tenantId=). */
export async function GET(request: NextRequest) {
  try {
    const tenantId = request.nextUrl.searchParams.get('tenantId');
    if (!tenantId) return NextResponse.json({ error: 'tenantId is required' }, { status: 400 });
    const { user } = await requireMembership.fromRequest(request, tenantId);
    const statuses = await getTeamTestimonyStatuses(user.id, tenantId);
    return NextResponse.json(statuses, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in team testimony statuses GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
