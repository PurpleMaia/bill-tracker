import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth/auth-guards';
import { getSeenUpdates, saveBillViews } from '@/db/queries/bill-views';

/** What the caller has seen of each bill: { seen: Record<billId, updates> | null }. */
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    return NextResponse.json({ seen: await getSeenUpdates(user.id) }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in bill views GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/** Records bills the caller has now seen: body { views: { billId, updates }[] }. */
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    const body = await request.json().catch(() => null);
    // saveBillViews drops anything malformed.
    await saveBillViews(user.id, body?.views ?? []);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in bill views POST:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
