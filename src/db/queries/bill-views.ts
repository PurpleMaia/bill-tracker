import { sql } from 'kysely';
import { db } from '@/db/kysely/client';
import { cleanViews, type BillView, type SeenUpdates } from '@/lib/bills/bill-views';
import { isUuid } from '@/lib/bills/search-params';

// What each person has seen of each bill (the board's "New" mark). Like every
// db/queries module these functions do no auth: callers pass the session's userId.

/** Postgres "undefined_table": migration 000047 has not been run on this database yet. */
const isMissingTable = (error: unknown) => (error as { code?: string } | null)?.code === '42P01';

/** How many updates the user has seen of each bill, or null when that isn't recorded yet (no table). */
export async function getSeenUpdates(userId: string): Promise<SeenUpdates | null> {
  try {
    const rows = await db
      .selectFrom('bill_views')
      .select(['bill_id', 'seen_updates'])
      .where('user_id', '=', userId)
      .execute();
    return Object.fromEntries(rows.map((r) => [r.bill_id, r.seen_updates]));
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn('[BILL VIEWS] No bill_views table, so no "New" marks. Run migration 000047.');
    return null;
  }
}

/** Records how much of each bill the user has now seen. Ids that aren't bills are ignored. */
export async function saveBillViews(userId: string, input: BillView[]): Promise<void> {
  const views = cleanViews(input, isUuid);
  if (views.length === 0) return;
  try {
    await db
      .insertInto('bill_views')
      .columns(['user_id', 'bill_id', 'seen_updates'])
      .expression(
        db
          .selectFrom('bills as b')
          .innerJoin(
            sql<{ bill_id: string; seen_updates: number }>`(
              select * from unnest(${views.map((v) => v.billId)}::uuid[], ${views.map((v) => v.updates)}::int[]) as t(bill_id, seen_updates)
            )`.as('v'),
            'v.bill_id',
            'b.id',
          )
          .select([sql<string>`${userId}::uuid`.as('user_id'), 'b.id as bill_id', 'v.seen_updates']),
      )
      .onConflict((oc) =>
        oc.columns(['user_id', 'bill_id']).doUpdateSet({
          seen_updates: (eb) => eb.ref('excluded.seen_updates'),
          seen_at: new Date(),
        }),
      )
      .execute();
  } catch (error) {
    if (!isMissingTable(error)) throw error;
  }
}
