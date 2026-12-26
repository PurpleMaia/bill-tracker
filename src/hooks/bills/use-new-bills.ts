import { useCallback, useEffect, useMemo } from 'react';
import { useBills } from '@/hooks/contexts/bills-context';
import { useKanbanBoard } from '@/hooks/contexts/kanban-board-context';
import { hasNewUpdate } from '@/lib/bills/bill-views';

/**
 * The bills on the board with news this person has not opened yet, and the
 * "New" filter. While the filter is on, a bill that has been opened stays in
 * the list (its mark clears): it must not vanish from under the reader.
 */
export function useNewBills() {
  const { bills, seenUpdates } = useBills();
  const { newOnlyIds, setNewOnlyIds } = useKanbanBoard();

  const newIds = useMemo(
    () => new Set(bills.filter((b) => hasNewUpdate(b.update_count, seenUpdates?.[b.id])).map((b) => b.id)),
    [bills, seenUpdates],
  );

  // "Me" to the whole organization, or an update that just arrived: let those in too.
  useEffect(() => {
    if (!newOnlyIds) return;
    const missing = [...newIds].filter((id) => !newOnlyIds.includes(id));
    if (missing.length > 0) setNewOnlyIds([...newOnlyIds, ...missing]);
  }, [newIds, newOnlyIds, setNewOnlyIds]);

  const toggleNewOnly = useCallback(
    () => setNewOnlyIds((on) => (on ? null : [...newIds])),
    [newIds, setNewOnlyIds],
  );

  return { newIds, newOnly: newOnlyIds !== null, toggleNewOnly };
}
