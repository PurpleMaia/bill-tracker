import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth/auth-guards';
import { listBillPositions, setBillPosition } from '@/db/queries/bill-positions';

function failed(error: any, method: string) {
  if (error?.statusCode) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode });
  }
  console.error(`Error in positions ${method}:`, error);
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
}

/** Where the caller stands on each bill: { positions: Record<billId, position> | null }. */
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    return NextResponse.json({ positions: await listBillPositions(user.id) });
  } catch (error) {
    return failed(error, 'GET');
  }
}

/** Records the caller's position on a bill: body { billId, position }, null to take it back. */
export async function PUT(request: NextRequest) {
  try {
    const { user } = await requireSession.fromRequest(request);
    await setBillPosition(user.id, await request.json().catch(() => null));
    return NextResponse.json({ success: true });
  } catch (error) {
    return failed(error, 'PUT');
  }
}
