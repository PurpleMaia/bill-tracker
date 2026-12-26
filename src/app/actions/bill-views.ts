'use server';

import { requireSession } from '@/lib/auth/auth-guards';
import { getSeenUpdates, saveBillViews } from '@/db/queries/bill-views';
import type { BillView, SeenUpdates } from '@/lib/bills/bill-views';

/** Server-action arm for data.billViews.list. What the caller has seen of each bill. */
export async function listBillViewsAction(): Promise<SeenUpdates | null> {
  const { user } = await requireSession.fromAction();
  return getSeenUpdates(user.id);
}

/** Server-action arm for data.billViews.save. */
export async function saveBillViewsAction(views: BillView[]): Promise<void> {
  const { user } = await requireSession.fromAction();
  return saveBillViews(user.id, views);
}
