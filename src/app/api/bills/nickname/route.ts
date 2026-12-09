import { NextRequest, NextResponse } from 'next/server';
import { setBillNicknameAction } from '@/app/actions/bills';

// Fetch arm for data.bills.setNickname. Thin transport over the action, which
// owns auth (session + "you track this bill") and validation, so both arms
// share one path. Body: { billId, nickname } — empty/null nickname removes it.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const nickname = await setBillNicknameAction({
      billId: body?.billId,
      nickname: body?.nickname ?? null,
    });
    return NextResponse.json({ success: true, nickname }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    console.error('Failed to save nickname:', error);
    return NextResponse.json({ success: false, error: 'Failed to save nickname' }, { status: 500 });
  }
}
