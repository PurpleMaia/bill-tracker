import { NextRequest, NextResponse } from 'next/server';
import { requireMembership, requireSession } from '@/lib/auth/auth-guards';
import { getViewerBoardBillIds } from '@/db/queries/community';

export async function GET(request: NextRequest) {
  try {
    const tenantId = request.nextUrl.searchParams.get('tenantId');
    const { user } = tenantId
      ? await requireMembership.fromRequest(request, tenantId)
      : await requireSession.fromRequest(request);
    const ids = await getViewerBoardBillIds(user.id, tenantId);
    return NextResponse.json({ ids }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in boards tracked-ids GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
