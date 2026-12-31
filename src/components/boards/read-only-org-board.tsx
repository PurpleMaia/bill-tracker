'use client';

import { useMemo, useState, type ReactNode } from 'react';
import type { PublicBoard } from '@/types/tenant';
import type { Bill } from '@/types/legislation';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBoardFilterScope } from '@/hooks/contexts/kanban-board-context';
import { useViewerBoardIds } from '@/hooks/use-community';
import { KanbanBoard } from '@/components/kanban/kanban-board';
import { KanbanHeader } from '@/components/kanban/kanban-header';
import { isActiveBill } from '@/lib/boards/community';
import { cn } from '@/lib/core/utils';
import { BoardBillsBridge } from './board-bills-bridge';
import { BoardLoading } from './board-loading';

/** "All 17 | Active, not on your board 9": everything, or the bills worth adding, counted as Browse does. */
function BoardFilter({ all, fresh, onlyNew, onChange }: { all: number; fresh: number; onlyNew: boolean; onChange: (onlyNew: boolean) => void }) {
  return (
    <div role="group" aria-label="Which bills to show" className="flex shrink-0 overflow-hidden rounded-md border border-rule-strong bg-paper-raised">
      {[{ value: false, label: 'All', count: all }, { value: true, label: 'Active, not on your board', count: fresh }].map(({ value, label, count }) => (
        <button
          key={label}
          type="button"
          aria-pressed={onlyNew === value}
          onClick={() => onChange(value)}
          className={cn(
            'h-[42px] whitespace-nowrap px-3.5 text-sm transition-colors last:flex-1 last:border-l last:border-rule-strong md:h-[38px]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            onlyNew === value ? 'bg-ulu-100 font-bold text-ulu' : 'font-medium text-foreground hover:bg-paper-sunk',
          )}
        >
          {label} <span className="tabular-nums">{count}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * An org's board as visitors see it, under a caller-supplied banner. Shared by
 * /community/<slug>, an admin's view of their own org there, and the embed.
 * `trackable` puts Track on every card; off for your own org and the embed.
 */
export function ReadOnlyOrgBoard({
  board,
  banner,
  trackable,
  whenEmpty,
  onCardClick,
  companionHref,
}: {
  board: PublicBoard;
  banner: ReactNode;
  trackable: boolean;
  /** Shown instead of empty columns when nothing is tracked. */
  whenEmpty?: ReactNode;
  /** Overrides opening the bill details dialog (the embed opens a new tab). */
  onCardClick?: (bill: Bill) => void;
  /** Embed: companion chips link out to this URL (no in-app dialog there). */
  companionHref?: (billId: string) => string;
}) {
  // Filters reset when arriving from another board: tag ids are per-org.
  useBoardFilterScope(`org:${board.org.tenantId}`);
  const { user } = useAuth();
  const { ids, loading } = useViewerBoardIds(trackable);
  const [onlyNew, setOnlyNew] = useState(false);
  // Stable Set so the KanbanCard memo comparator doesn't re-render every card.
  const testimonyBillIds = useMemo(() => new Set(board.testimonyBillIds), [board]);
  const fresh = useMemo(() => board.bills.filter((b) => !ids?.has(b.id) && isActiveBill({ ...b, bill_status: b.current_bill_status })), [board, ids]);

  // Wait for both, so cards don't change from Track to "On your board" on arrival.
  if (loading) return <BoardLoading />;

  // With nothing on your own board, everything is new and there is no choice to make.
  const compares = trackable && !!user && !!ids && ids.size > 0;
  const filtering = compares && onlyNew;

  return (
    <BoardBillsBridge bills={filtering ? fresh : board.bills} loadingBills={false}>
      <div className="flex h-full min-h-0 flex-col">
        {banner}
        {whenEmpty && board.bills.length === 0 ? whenEmpty : (
          <>
            <KanbanHeader
              variant="active-boards"
              boardFilter={compares && <BoardFilter all={board.bills.length} fresh={fresh.length} onlyNew={onlyNew} onChange={setOnlyNew} />}
            />
            <KanbanBoard
              readOnly
              boardMode="active-boards"
              orgTestimonyBillIds={testimonyBillIds}
              trackedBillIds={ids ?? undefined}
              trackable={trackable}
              emptyColumn={filtering ? 'Nothing new here.' : undefined}
              onCardClick={onCardClick}
              companionHref={companionHref}
            />
          </>
        )}
      </div>
    </BoardBillsBridge>
  );
}
