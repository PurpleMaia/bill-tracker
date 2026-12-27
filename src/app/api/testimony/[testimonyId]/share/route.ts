import { NextRequest, NextResponse } from 'next/server';
import { requireMembership, requireSession } from '@/lib/auth/auth-guards';
import { shareTestimony } from '@/db/queries/testimony';

/** Shares the caller's own private testimony with an org they belong to: `{ tenantId }`. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ testimonyId: string }> }
) {
  try {
    await requireSession.fromRequest(request);
    const { tenantId } = await request.json().catch(() => ({}));
    if (typeof tenantId !== 'string' || !tenantId) {
      return NextResponse.json({ error: 'Choose an organization to share it with.' }, { status: 400 });
    }
    const { user } = await requireMembership.fromRequest(request, tenantId);
    const { testimonyId } = await params;
    return NextResponse.json(await shareTestimony(user.id, testimonyId, tenantId), { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in testimony share POST:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
