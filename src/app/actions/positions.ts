'use server';

import { requireSession } from '@/lib/auth/auth-guards';
import { listBillPositions, setBillPosition } from '@/db/queries/bill-positions';
import type { BillPositionInput, BillPositions } from '@/types/positions';

/** Server-action arm for data.positions.list. Where the caller stands on each bill. */
export async function listBillPositionsAction(): Promise<BillPositions | null> {
  const { user } = await requireSession.fromAction();
  return listBillPositions(user.id);
}

/** Server-action arm for data.positions.set. */
export async function setBillPositionAction(input: BillPositionInput): Promise<void> {
  const { user } = await requireSession.fromAction();
  return setBillPosition(user.id, input);
}
