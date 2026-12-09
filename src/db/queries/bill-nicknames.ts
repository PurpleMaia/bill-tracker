// Personal bill nicknames (user_bill_preferences). A user may nickname only a
// bill they track; the nickname is theirs alone and shows wherever they see
// the bill. NOT 'use server': callers pass a session-derived userId.

import { db } from '@/db/kysely/client';

/** The user's nicknames for these bills, keyed by bill id (absent = none). */
export async function getUserBillNicknames(userId: string, billIds: string[]): Promise<Map<string, string>> {
  if (billIds.length === 0) return new Map();
  const rows = await db
    .selectFrom('user_bill_preferences')
    .select(['bill_id', 'nickname'])
    .where('user_id', '=', userId)
    .where('bill_id', 'in', billIds)
    .execute();
  return new Map(rows.map((r) => [r.bill_id, r.nickname]));
}

/**
 * Whether the user tracks this bill in any context (personal or an org). Not
 * tenant-filtered on purpose: a nickname is personal, and many user_bills rows
 * have tenant_id NULL.
 */
export async function userTracksBill(userId: string, billId: string): Promise<boolean> {
  const row = await db
    .selectFrom('user_bills')
    .select('id')
    .where('user_id', '=', userId)
    .where('bill_id', '=', billId)
    .executeTakeFirst();
  return !!row;
}

/** Sets (or, with null, removes) the user's nickname for a bill. */
export async function setUserBillNickname(userId: string, billId: string, nickname: string | null): Promise<void> {
  if (nickname === null) {
    await db
      .deleteFrom('user_bill_preferences')
      .where('user_id', '=', userId)
      .where('bill_id', '=', billId)
      .execute();
    return;
  }
  await db
    .insertInto('user_bill_preferences')
    .values({ user_id: userId, bill_id: billId, nickname })
    .onConflict((oc) =>
      oc.columns(['user_id', 'bill_id']).doUpdateSet({ nickname, updated_at: new Date() }),
    )
    .execute();
}
