import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth/auth-guards';
import { listPendingInvitesForUser } from '@/db/queries/tenants';

/** Open org invites addressed to the signed-in user's email (the account menu's notice). */
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    const invites = await listPendingInvitesForUser(user);
    return NextResponse.json({ invites }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Pending invites error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
