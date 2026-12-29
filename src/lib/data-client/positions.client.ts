import { defineClient } from './define-client';
import { listBillPositionsAction, setBillPositionAction } from '@/app/actions/positions';
import type { BillPositionInput, BillPositions } from '@/types/positions';

// ---- fetch arm (hits /api/positions) ----

async function listBillPositionsFetch(): Promise<BillPositions | null> {
  const res = await fetch('/api/positions');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to load your positions');
  }
  return (await res.json()).positions;
}

async function setBillPositionFetch(input: BillPositionInput): Promise<void> {
  const res = await fetch('/api/positions', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to save your position');
  }
}

export const positionsClient = defineClient('positions', {
  list: { action: listBillPositionsAction, fetch: listBillPositionsFetch },
  set: { action: setBillPositionAction, fetch: setBillPositionFetch },
});
