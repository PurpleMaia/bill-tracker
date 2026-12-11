import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth/auth-guards';
import { listNotifications } from '@/db/queries/notifications';

/** The caller's recent notifications and unread count. */
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    return NextResponse.json(await listNotifications(user.id), { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in notifications GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
