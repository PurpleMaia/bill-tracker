import { NextRequest, NextResponse } from 'next/server';
import { requireMembership, requireSession } from '@/lib/auth/auth-guards';
import { deleteComment } from '@/db/queries/bill-comments';

/** Deletes a comment: the caller's own, or (org admins, with ?tenantId=) any in their org. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ commentId: string }> }
) {
  try {
    const { commentId } = await params;
    const tenantId = request.nextUrl.searchParams.get('tenantId') || undefined;
    if (tenantId) {
      const { user, orgRole } = await requireMembership.fromRequest(request, tenantId);
      await deleteComment(user.id, commentId, orgRole === 'admin' ? tenantId : undefined);
    } else {
      const { user } = await requireSession.fromRequest(request);
      await deleteComment(user.id, commentId);
    }
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in comment DELETE:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
