import { db } from '@/db/kysely/client';
import { isUuid } from '@/lib/bills/search-params';
import { ApiError } from '@/lib/core/errors';
import { toPosition } from '@/lib/testimony/positions';
import type { BillPositions } from '@/types/positions';
import type { TestimonyPosition } from '@/types/testimony';

// Where each person stands on each bill. Private to them. Like every db/queries
// module these functions do no auth: callers pass the session's userId.

/** Postgres "undefined_table": migration 000050 has not been run on this database yet. */
const isMissingTable = (error: unknown) => (error as { code?: string } | null)?.code === '42P01';

/** The user's position on each bill they have one for, or null when positions can't be saved yet (no table). */
export async function listBillPositions(userId: string): Promise<BillPositions | null> {
  try {
    const rows = await db.selectFrom('bill_positions').select(['bill_id', 'position']).where('user_id', '=', userId).execute();
    return Object.fromEntries(rows.flatMap((r) => {
      const position = toPosition(r.position);
      return position ? [[r.bill_id, position]] : [];
    }));
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn('[BILL POSITIONS] No bill_positions table, so positions are not kept. Run migration 000050.');
    return null;
  }
}

/** Records where the user stands on a bill; null takes it back. */
export async function saveBillPosition(userId: string, billId: string, position: TestimonyPosition | null): Promise<void> {
  try {
    if (position === null) {
      await db.deleteFrom('bill_positions').where('user_id', '=', userId).where('bill_id', '=', billId).execute();
      return;
    }
    await db
      .insertInto('bill_positions')
      .values({ user_id: userId, bill_id: billId, position })
      .onConflict((oc) => oc.columns(['user_id', 'bill_id']).doUpdateSet({ position, updated_at: new Date() }))
      .execute();
  } catch (error) {
    // 23503: the bill doesn't exist.
    if ((error as { code?: string } | null)?.code === '23503') throw new ApiError('BILL_NOT_FOUND', 404, 'Bill not found');
    if (!isMissingTable(error)) throw error;
  }
}

/** saveBillPosition for input straight from a browser. */
export async function setBillPosition(userId: string, input: { billId?: unknown; position?: unknown } | null): Promise<void> {
  const position = toPosition(input?.position);
  if (typeof input?.billId !== 'string' || !isUuid(input.billId) || (position === null && input.position !== null)) {
    throw new ApiError('INVALID_INPUT', 400, 'A bill and a position are required');
  }
  return saveBillPosition(userId, input.billId, position);
}
