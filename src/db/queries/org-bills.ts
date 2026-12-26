import { db } from '@/db/kysely/client';

/**
 * Gives an organization its own status for bills it has just started tracking.
 * Starts from `bills.bill_status`, not `ai_status`, which is NULL for most
 * bills. A status it already has is left alone.
 */
export async function seedOrgBills(tenantId: string, billIds: string[]): Promise<void> {
  if (billIds.length === 0) return;
  const bills = await db
    .selectFrom('bills')
    .select(['id', 'bill_status', 'ai_status'])
    .where('id', 'in', billIds)
    .execute();
  if (bills.length === 0) return;
  await db
    .insertInto('org_bills')
    .values(bills.map((bill) => ({
      tenant_id: tenantId,
      bill_id: bill.id,
      bill_status: bill.bill_status ?? bill.ai_status ?? 'unassigned',
    })))
    .onConflict((oc) => oc.columns(['tenant_id', 'bill_id']).doNothing())
    .execute();
}
