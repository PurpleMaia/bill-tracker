import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireMembership } from '@/lib/auth/auth-guards';
import type { TestimonyOrgContext } from '@/lib/testimony/testimony-access';
import {
  deleteTestimonyById,
  getTestimonyById,
  markTestimonySubmittedById,
  updateTestimony,
} from '@/db/queries/testimony';

// One testimony by id — a bill can have several, one per hearing round.
// Without a tenantId only the caller's own testimony is reachable. With one
// (membership checked), teammates' testimonies for that org can be read, and
// org admins can also save them and mark them submitted. Delete is author-only.

/** The caller, plus their org context when a tenantId is given (membership checked). */
async function callerIn(
  request: NextRequest,
  tenantId: unknown,
): Promise<{ userId: string; org?: TestimonyOrgContext }> {
  if (typeof tenantId !== 'string' || !tenantId) {
    const { user } = await requireSession.fromRequest(request);
    return { userId: user.id };
  }
  const { user, orgRole } = await requireMembership.fromRequest(request, tenantId);
  return { userId: user.id, org: { tenantId, orgRole } };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ testimonyId: string }> }
) {
  try {
    const { userId, org } = await callerIn(request, request.nextUrl.searchParams.get('tenantId'));
    const { testimonyId } = await params;
    const testimony = await getTestimonyById(userId, testimonyId, org);
    return NextResponse.json(testimony, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in testimony-by-id GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ testimonyId: string }> }
) {
  try {
    const { testimonyId } = await params;
    const body = await request.json();
    const { userId, org } = await callerIn(request, body.tenantId);
    const testimony = await updateTestimony(userId, testimonyId, body, org);
    return NextResponse.json(testimony, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in testimony-by-id PUT:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/** Marks it submitted; `{ submitted: false }` moves it back to drafts. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ testimonyId: string }> }
) {
  try {
    const body = await request.json().catch(() => ({}));
    const { userId, org } = await callerIn(request, body?.tenantId);
    const { testimonyId } = await params;
    const testimony = await markTestimonySubmittedById(userId, testimonyId, org, body?.submitted !== false);
    return NextResponse.json(testimony, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in testimony-by-id PATCH:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ testimonyId: string }> }
) {
  try {
    const { user } = await requireSession.fromRequest(request);
    const { testimonyId } = await params;
    await deleteTestimonyById(user.id, testimonyId);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in testimony-by-id DELETE:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
