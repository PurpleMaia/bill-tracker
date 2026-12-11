import { NextRequest, NextResponse, after } from 'next/server';
import { requireMembership, requireSession } from '@/lib/auth/auth-guards';
import { addComment, listComments } from '@/db/queries/bill-comments';
import { notifyCommentPosted } from '@/services/comment-notifications';

type Params = { params: Promise<{ id: string }> };

/** A bill's comments: the org's with ?tenantId=, else the caller's personal notes. */
export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const tenantId = request.nextUrl.searchParams.get('tenantId') || undefined;
    const { user } = tenantId
      ? await requireMembership.fromRequest(request, tenantId)
      : await requireSession.fromRequest(request);
    const comments = await listComments(user.id, id, tenantId);
    return NextResponse.json(comments, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in bill comments GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/** Posts a comment on the bill (in the org with tenantId, else a personal note). */
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { body?: string; tenantId?: string };
    const tenantId = body?.tenantId || undefined;
    const { user } = tenantId
      ? await requireMembership.fromRequest(request, tenantId)
      : await requireSession.fromRequest(request);
    const comment = await addComment(user.id, { billId: id, body: body?.body ?? '', tenantId });
    // Org comments notify teammates tracking the bill; personal notes notify no one.
    if (tenantId) {
      after(() => notifyCommentPosted({ commentId: comment.id, billId: comment.billId, tenantId, authorId: user.id, body: comment.body }));
    }
    return NextResponse.json(comment, { status: 201 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in bill comments POST:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
