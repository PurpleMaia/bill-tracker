import { defineClient } from './define-client';
import { listBillViewsAction, saveBillViewsAction } from '@/app/actions/bill-views';
import type { BillView, SeenUpdates } from '@/lib/bills/bill-views';

// ---- fetch arm (hits /api/bill-views) ----

async function listBillViewsFetch(): Promise<SeenUpdates | null> {
  const res = await fetch('/api/bill-views');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to load seen bills');
  }
  return (await res.json()).seen;
}

async function saveBillViewsFetch(views: BillView[]): Promise<void> {
  const res = await fetch('/api/bill-views', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ views }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to save seen bills');
  }
}

export const billViewsClient = defineClient('billViews', {
  list: { action: listBillViewsAction, fetch: listBillViewsFetch },
  save: { action: saveBillViewsAction, fetch: saveBillViewsFetch },
});
