'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useBills } from '@/hooks/contexts/bills-context';
import { useKanbanBoard } from '@/hooks/contexts/kanban-board-context';

/**
 * "View on board" for a just-tracked bill: opens Your Bills with ?focus=<id>,
 * which KanbanBoard consumes to scroll to the bill's column and card and ring
 * it. Switches to the kanban view first — focusing needs the board mounted,
 * and the user may have left it on Spreadsheet or Calendar. An archived bill (a
 * past session's) also turns on archived bills, which the board hides otherwise.
 */
export function useViewOnBoard() {
  const router = useRouter();
  const { setView } = useKanbanBoard();
  const { setShowArchived } = useBills();
  return useCallback(
    (billId: string, archived: boolean) => {
      setView('kanban');
      if (archived) setShowArchived(true);
      router.push(`/tracker?focus=${encodeURIComponent(billId)}`);
    },
    [router, setView, setShowArchived],
  );
}
