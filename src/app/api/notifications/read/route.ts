import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth/auth-guards';
import { markNotificationsRead } from '@/db/queries/notifications';
import type { MarkNotificationsReadInput } from '@/types/notifications';

/** Marks the caller's notifications read: body { ids: string[] } or { all: true }. */
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    const input = (await request.json().catch(() => ({}))) as MarkNotificationsReadInput;
    await markNotificationsRead(user.id, input ?? { ids: [] });
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in notifications read POST:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
