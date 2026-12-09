import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth/auth-guards';
import { declineInviteForUser } from '@/db/queries/tenants';

/** Declines an open org invite addressed to the signed-in user's email. */
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    const body = await request.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token : '';
    if (!token) return NextResponse.json({ error: 'No invite provided.' }, { status: 400 });
    await declineInviteForUser(token, user);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Decline invite error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
