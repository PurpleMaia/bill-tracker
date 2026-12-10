import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth/auth-guards';
import { limitFixedWindow, retryAfterMs } from '@/lib/core/ratelimit-memory';
import { acceptInviteForUser } from '@/db/queries/tenants';

const ACCEPT_RATE_LIMIT = { limit: 20, windowMs: 15 * 60_000 };

/**
 * Accepts an invite for the signed-in user — the path for someone who already
 * has an account (new users redeem theirs while registering). The invite must
 * be addressed to the user's email.
 */
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    const rl = limitFixedWindow(`accept-invite:${user.id}`, ACCEPT_RATE_LIMIT.limit, ACCEPT_RATE_LIMIT.windowMs);
    if (!rl.ok) {
      const retryMs = retryAfterMs(rl.resetAt);
      return NextResponse.json(
        { error: 'Too many attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': Math.ceil(retryMs / 1000).toString() } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token : '';
    if (!token) return NextResponse.json({ error: 'No invite provided.' }, { status: 400 });

    const result = await acceptInviteForUser(token, user);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ tenantId: result.tenantId }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Accept invite error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
