import { db } from '@/db/kysely/client';
import { ApiError } from '@/lib/core/errors';
import { fullNameOrUsername } from '@/lib/auth/profile';
import { isUuid } from '@/lib/bills/search-params';
import { normalizeCommentBody } from '@/lib/comments/bill-comments';
import type { OrgRole } from '@/db/types';
import type { AddCommentInput, BillComment, BillCommentsPage } from '@/types/comments';

// The bill dialog's Comments tab. Like every db/queries module these functions
// do no auth: callers (guarded actions/routes) pass the session's userId, and a
// tenantId only after checking membership.
//
// tenant_id set   → an org comment, visible to every member of that org.
// tenant_id NULL  → a personal note, visible only to its author.

function baseQuery() {
  return db
    .selectFrom('bill_comments as c')
    .innerJoin('user as u', 'u.id', 'c.user_id')
    // The author's CURRENT role in the comment's org; null once they've left it.
    .leftJoin('members as m', (join) =>
      join.onRef('m.user_id', '=', 'c.user_id').onRef('m.tenant_id', '=', 'c.tenant_id'),
    )
    .select([
      'c.id',
      'c.bill_id',
      'c.user_id',
      'c.tenant_id',
      'c.body',
      'c.created_at',
      'u.first_name',
      'u.last_name',
      'u.username',
      'm.org_role',
    ]);
}

type Row = Awaited<ReturnType<ReturnType<typeof baseQuery>['execute']>>[number];

function toComment(row: Row, userId: string): BillComment {
  return {
    id: row.id,
    billId: row.bill_id,
    body: row.body,
    createdAt: new Date(row.created_at).toISOString(),
    author: fullNameOrUsername({
      firstName: row.first_name,
      lastName: row.last_name,
      username: row.username,
    }),
    authorRole: row.tenant_id ? ((row.org_role as OrgRole | null) ?? null) : null,
    mine: row.user_id === userId,
  };
}

/**
 * Whether the user tracks the bill, which commenting requires. In an org, a
 * tracking row scoped to it counts, and so does a NULL-tenant row (most rows
 * predate tenant scoping, so a strict match would wrongly lock members out).
 * Without an org, any tracking row counts — the same rule as Find Bills.
 */
export async function userTracksBill(userId: string, billId: string, tenantId?: string): Promise<boolean> {
  const row = await db
    .selectFrom('user_bills')
    .select('id')
    .where('user_id', '=', userId)
    .where('bill_id', '=', billId)
    .$if(!!tenantId, (qb) => qb.where((eb) => eb.or([eb('tenant_id', '=', tenantId!), eb('tenant_id', 'is', null)])))
    .executeTakeFirst();
  return !!row;
}

/**
 * Comments on one bill, oldest first (a conversation reads top-down). With a
 * tenantId, every comment posted in that org; without, the user's personal
 * notes. Anyone allowed to call this may read; `canComment` says whether they
 * may also post (they must track the bill).
 */
export async function listComments(userId: string, billId: string, tenantId?: string): Promise<BillCommentsPage> {
  if (!isUuid(billId)) throw new ApiError('NOT_FOUND', 404, 'Bill not found');
  let query = baseQuery().where('c.bill_id', '=', billId);
  query = tenantId
    ? query.where('c.tenant_id', '=', tenantId)
    : query.where('c.tenant_id', 'is', null).where('c.user_id', '=', userId);
  const [rows, canComment] = await Promise.all([
    query.orderBy('c.created_at', 'asc').execute(),
    userTracksBill(userId, billId, tenantId),
  ]);
  return { comments: rows.map((row) => toComment(row, userId)), canComment };
}

/** Posts a comment (or personal note, without a tenantId); returns it. */
export async function addComment(userId: string, input: AddCommentInput): Promise<BillComment> {
  let body: string | null;
  try {
    body = normalizeCommentBody(input?.body);
  } catch (e) {
    throw new ApiError('INVALID_INPUT', 400, (e as Error).message);
  }
  if (!body) throw new ApiError('INVALID_INPUT', 400, 'Write something first');

  if (typeof input.billId !== 'string' || !isUuid(input.billId)) throw new ApiError('NOT_FOUND', 404, 'Bill not found');
  const bill = await db.selectFrom('bills').select('id').where('id', '=', input.billId).executeTakeFirst();
  if (!bill) throw new ApiError('NOT_FOUND', 404, 'Bill not found');
  if (!(await userTracksBill(userId, input.billId, input.tenantId))) {
    throw new ApiError('FORBIDDEN', 403, 'Track this bill to comment on it');
  }

  const { id } = await db
    .insertInto('bill_comments')
    .values({ bill_id: input.billId, user_id: userId, tenant_id: input.tenantId ?? null, body })
    .returning('id')
    .executeTakeFirstOrThrow();

  const row = await baseQuery().where('c.id', '=', id).executeTakeFirstOrThrow();
  return toComment(row, userId);
}

/**
 * Deletes a comment. The author may always delete their own; with
 * `adminOfTenant` (the caller's membership was checked as admin of that org),
 * any comment posted in that org may be removed too.
 */
export async function deleteComment(userId: string, commentId: string, adminOfTenant?: string): Promise<void> {
  if (!isUuid(commentId)) throw new ApiError('NOT_FOUND', 404, 'Comment not found');
  const result = await db
    .deleteFrom('bill_comments')
    .where('id', '=', commentId)
    .where((eb) =>
      adminOfTenant
        ? eb.or([eb('user_id', '=', userId), eb('tenant_id', '=', adminOfTenant)])
        : eb('user_id', '=', userId),
    )
    .executeTakeFirst();
  if (Number(result.numDeletedRows) === 0) throw new ApiError('NOT_FOUND', 404, 'Comment not found');
}
