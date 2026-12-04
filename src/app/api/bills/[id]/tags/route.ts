import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../db/kysely/client';
import { validateSession } from '@/lib/auth/session';
import { getSessionCookie } from '@/lib/auth/cookies';
import { requireMembership } from '@/lib/auth/auth-guards';
import { canApplyTags } from '@/lib/auth/permissions';
import { tagsSchema } from '@/lib/auth/validators';
import { validateMembership } from '@/db/queries/tenants';
import { updateBillTags } from '@/db/queries/tags';

// GET - Get tags for a specific bill (requires tenant context)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: billId } = await params;

    const sessionToken = getSessionCookie(request);
    if (!sessionToken) {
      return NextResponse.json({ tags: [] });
    }

    let user;
    try {
      user = await validateSession(sessionToken);
    } catch {
      return NextResponse.json({ tags: [] });
    }

    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenantId');
    if (!tenantId) {
      return NextResponse.json({ tags: [] });
    }

    await validateMembership(user.id, tenantId);

    const tags = await db
      .selectFrom('bill_tags as bt')
      .innerJoin('tags as t', 'bt.tag_id', 't.id')
      .select([
        't.id',
        't.name',
        't.color',
        't.tenant_id',
        't.created_at',
        't.updated_at',
      ])
      .where('bt.bill_id', '=', billId)
      .where('t.tenant_id', '=', tenantId)
      .orderBy('t.name', 'asc')
      .execute();

    return NextResponse.json({ tags });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error fetching bill tags:', error);
    return NextResponse.json(
      { error: 'Failed to fetch bill tags' },
      { status: 500 }
    );
  }
}

// POST - Set a bill's tags for one org (any member of it, requires tenant context)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();
    const { tagIds, tenantId } = body;
    const { id: billId } = await params;

    if (!tenantId) {
      return NextResponse.json({ error: 'tenantId is required' }, { status: 400 });
    }

    // Must be a MEMBER OF THIS TENANT (admin or worker). Tag ids are checked
    // against the tenant below, so one org can never touch another's tags.
    const { orgRole } = await requireMembership.fromRequest(request, tenantId);
    if (!canApplyTags(orgRole)) {
      return NextResponse.json({ error: 'Not allowed to tag bills' }, { status: 403 });
    }

    const validation = tagsSchema.safeParse({ tagIds });
    if (!validation.success) {
      return NextResponse.json({ error: validation.error.issues.map(i => i.message).join(', ') }, { status: 400 });
    }

    // Validates every tag id before replacing anything, in one transaction.
    const tags = await updateBillTags(billId, validation.data.tagIds, tenantId);

    return NextResponse.json({ tags });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error updating bill tags:', error);
    return NextResponse.json(
      { error: 'Failed to update bill tags' },
      { status: 500 }
    );
  }
}
