import { NextRequest, NextResponse } from 'next/server';
import { optionalSession, requireMembership } from '@/lib/auth/auth-guards';
import { getCommunity } from '@/db/queries/community';

// Fetch arm for data.boards.getCommunity. Public boards are open to everyone;
// ?tenantId= compares them with that organization's board, for its members.
export async function GET(request: NextRequest) {
  try {
    const tenantId = request.nextUrl.searchParams.get('tenantId');
    const { user } = tenantId
      ? await requireMembership.fromRequest(request, tenantId)
      : await optionalSession.fromRequest(request);
    return NextResponse.json(await getCommunity(user?.id ?? null, tenantId));
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in community GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
