import type { Community } from '@/types/tenant';
import { db } from '@/db/kysely/client';
import { hawaiiDay } from '@/lib/legislators/contact-stage';
import { getBatchDrafts, getLatestStatusUpdates } from './bills-read';
import { toBillSearchResult } from './bill-mappers';

/**
 * The bills on the viewer's board: their organization's, whoever added them, or
 * their own without one. Caller must have checked membership of `tenantId`.
 */
export async function getViewerBoardBillIds(userId: string, tenantId?: string | null): Promise<string[]> {
  const query = db.selectFrom('user_bills').select('bill_id').distinct();
  const rows = await (tenantId
    ? query.where('tenant_id', '=', tenantId)
    : query.where('user_id', '=', userId).where('tenant_id', 'is', null)
  ).execute();
  return rows.map((r) => r.bill_id).filter((id): id is string => id !== null);
}

/** The Community list. Caller must have checked membership of `tenantId`. */
export async function getCommunity(userId: string | null, tenantId?: string | null): Promise<Community> {
  const ownId = userId ? tenantId ?? null : null;
  const [tenants, follows, mineIds] = await Promise.all([
    db
      .selectFrom('tenants')
      .select(['id', 'name', 'slug', 'description', 'public_board'])
      .where((eb) => (ownId ? eb.or([eb('public_board', '=', true), eb('id', '=', ownId)]) : eb('public_board', '=', true)))
      .orderBy('name')
      .execute(),
    userId
      ? db.selectFrom('org_follows').select('tenant_id').where('user_id', '=', userId).execute()
      : Promise.resolve([]),
    userId ? getViewerBoardBillIds(userId, tenantId) : Promise.resolve([]),
  ]);

  const publicIds = tenants.filter((t) => t.id !== ownId).map((t) => t.id);
  const onBoards = publicIds.length
    ? await db
        .selectFrom('user_bills as ub')
        .innerJoin('bills as b', 'b.id', 'ub.bill_id')
        .select((eb) => ['ub.tenant_id', 'b.id', 'b.archived', eb.fn.min('ub.adopted_at').as('added_at')])
        .where('ub.tenant_id', 'in', publicIds)
        // Several members can track a bill: it is on the board once, since the first of them.
        .groupBy(['ub.tenant_id', 'b.id', 'b.archived'])
        .execute()
    : [];

  const billIds = [...new Set(onBoards.filter((r) => !r.archived).map((r) => r.id))];
  const [rows, updates, drafts, followers] = await Promise.all([
    billIds.length
      ? db
          .selectFrom('bills')
          .select([
            'id', 'bill_number', 'bill_title', 'description', 'year', 'bill_status',
            'dead', 'bill_url', 'updated_at', 'nickname', 'committee_assignment',
          ])
          .where('id', 'in', billIds)
          .execute()
      : Promise.resolve([]),
    getLatestStatusUpdates(billIds),
    getBatchDrafts(billIds),
    ownId
      ? db
          .selectFrom('org_follows')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('tenant_id', '=', ownId)
          .executeTakeFirst()
      : Promise.resolve(undefined),
  ]);

  const mine = new Set(mineIds);
  const followed = new Set(follows.map((f) => f.tenant_id));
  const own = tenants.find((t) => t.id === ownId);
  return {
    orgs: tenants
      .filter((t) => t.id !== ownId)
      .map((t) => {
        const board = onBoards.filter((r) => r.tenant_id === t.id);
        const current = board.filter((r) => !r.archived);
        return {
          tenantId: t.id,
          name: t.name,
          slug: t.slug,
          description: t.description,
          isFollowing: followed.has(t.id),
          billCount: board.length,
          billIds: current.map((r) => r.id),
          // The day only: a public list has no use for the minute someone pressed Track.
          addedOn: current.map((r) => (r.added_at ? hawaiiDay(r.added_at) : '')),
        };
      }),
    bills: rows.map((r) => ({
      ...toBillSearchResult(r, updates.get(r.id), mine.has(r.id)),
      drafts: drafts[r.id],
    })),
    compares: mine.size > 0,
    mine: own
      ? {
          tenantId: own.id,
          name: own.name,
          slug: own.slug,
          publicBoard: own.public_board,
          billCount: mine.size,
          followerCount: Number(followers?.count ?? 0),
        }
      : null,
  };
}
