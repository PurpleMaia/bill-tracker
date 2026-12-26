

'use client';

import { syncCompanionStatus } from '@/lib/bills/companions';
import React, { useRef } from 'react';
import Link from 'next/link';
import type { Bill, TempBill } from '@/types/legislation';
import { KanbanCard } from './kanban-card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Draggable } from '@hello-pangea/dnd';
import { cn } from '@/lib/core/utils';
import { TempBillCard } from './temp-card';
import { HelpCircle, Plus } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { COLUMN_DESCRIPTIONS, PHASE_LABELS, getColumnPhaseBg, getColumnStepName, getLegislativePhase } from '@/lib/bills/kanban-columns';
import { columnTrackSearchHref } from '@/lib/bills/track-bill-links';
import { useAuth } from '@/hooks/contexts/auth-context';

// Adds readOnly prop to control card rendering
// When readOnly=true, cards aren't wrapped in Draggable components

export interface KanbanColumnProps extends React.HTMLAttributes<HTMLDivElement> {
  columnId: any; // keep as-is since your board passes a string id
  title: string;
  bills: Bill[];
  isDraggingOver: boolean;
  draggingBillId: string | null;
  children?: React.ReactNode; // Droppable placeholder
  onCardClick: (bill: Bill) => void;
  readOnly?: boolean;
  onUnadopt?: (billId: string) => void;
  showUnadoptButton?: boolean;

  // NEW — pending proposals support
  pendingTempBills?: TempBill[];
  canModerate?: boolean; // show Approve/Reject for supervisors/admins
  onApproveTemp?: (billId: string) => void;
  onRejectTemp?: (billId: string) => void;
  onUndoProposal?: (billId: string) => void;
  onTempCardClick?: (tempBill: TempBill) => void; // Handler for temp card clicks
  billCardRefs?: React.MutableRefObject<Map<string, HTMLDivElement>>; // Shared refs for all bill cards
  columnScrollViewportRefs?: React.MutableRefObject<Map<number, HTMLDivElement>>; // Shared refs for all column scroll viewports
  columnIndex?: number; // Index of this column in the board

  enableDnd?: boolean;

  boardMode?: import('@/lib/bills/board-display').BoardMode;
  orgTestimonyBillIds?: Set<string>;
  trackedBillIds?: Set<string>;
  onTrackForSelf?: (bill: Bill) => void;
  /** Every board bill's current status, by id (is a companion on this board, and its live stage). */
  boardStatusById?: Map<string, string>;
  onTrackCompanion?: (bill: Bill) => Promise<void>;
  companionHref?: (billId: string) => string;
  /** The board is narrowed by a search or filter, so an empty column has no matches, not no bills. */
  filtered?: boolean;
  /** Card to ring briefly — set when "View on board" lands on it. */
  highlightedBillId?: string | null;
}


export const KanbanColumn = React.forwardRef<HTMLDivElement, KanbanColumnProps>(
  (
    {
      columnId,
      title,
      bills,
      isDraggingOver,
      draggingBillId,
      onCardClick,
      onUnadopt,
      showUnadoptButton = false,
      children,
      className,
      readOnly = false,

      pendingTempBills = [],
      canModerate = false,
      onApproveTemp,
      onRejectTemp,
      onUndoProposal,
      onTempCardClick,
      billCardRefs: sharedBillCardRefs,
      columnScrollViewportRefs,
      columnIndex,

      enableDnd = false,

      boardMode = 'own',
      orgTestimonyBillIds,
      trackedBillIds,
      onTrackForSelf,
      boardStatusById,
      onTrackCompanion,
      companionHref,
      highlightedBillId,
      filtered = false,
      ...props
    },
    ref
  ) => {
    const { user } = useAuth();

    // Use shared refs from parent, or create local ones if not provided
    const localBillCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

    const billCardRefsToUse = sharedBillCardRefs || localBillCardRefs;

    const pendingCount = pendingTempBills?.length ?? 0;
    const phase = PHASE_LABELS[getLegislativePhase(columnId)];
    const stepName = getColumnStepName(columnId, title);

    return (
      <div
        ref={ref}
        className={cn(
          // Column width = (viewport − board padding − gaps) / N so an exact
          // number of columns is visible per breakpoint: 2 sm/md, 3 lg (small
          // laptop), 4 xl (laptop), 5 2xl (desktop). Phones show one centered
          // column 2.5rem narrower than the board, leaving a ~0.75rem stub of
          // each neighbour peeking in — the cue that the board scrolls sideways.
          'flex h-full shrink-0 flex-col overflow-hidden rounded-[18px]',
          'w-[calc(100vw-3.5rem)] sm:w-[calc((100vw-1.5rem)/2)] md:w-[calc((100vw-3rem)/2)]',
          'lg:w-[calc((100vw-4rem)/3)] xl:w-[calc((100vw-5rem)/4)] 2xl:w-[calc((100vw-6rem)/5)]',
          getColumnPhaseBg(columnId),
          isDraggingOver ? 'ring-2 ring-inset ring-ulu/40' : '',
          className
        )}
        {...props}
      >
        {/* Header: the phase, the step in the headline face, how many bills. */}
        <div className="flex items-start justify-between gap-2 px-4 pb-1 pt-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold leading-[18px] text-ink/75">
              {phase}
              {pendingCount > 0 && <span className="text-ink"> · {pendingCount} to review</span>}
            </p>
            <h2 className="font-display text-lg font-extrabold leading-[22px] tracking-[-0.01em] text-foreground">
              {stepName}
            </h2>
          </div>

          <span className="flex shrink-0 items-center gap-1.5">
            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-paper-raised px-1.5 text-[13px] font-semibold tabular-nums text-foreground" aria-label={`${bills.length} ${bills.length === 1 ? 'bill' : 'bills'}`}>
              {bills.length}
            </span>
            {/* What this stage means. The column already shows its name, so the
                popover only explains it. */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  className="-mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-paper-raised/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`What does "${phase}: ${stepName}" mean?`}
                  data-page-tour="column-info"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-72" align="end" sideOffset={18} aria-label={`${phase}: ${stepName}`}>
                <p className="text-sm leading-relaxed text-foreground">
                  {COLUMN_DESCRIPTIONS[columnId] ?? 'No description available for this stage.'}
                </p>
              </PopoverContent>
            </Popover>
          </span>
        </div>

        {/* Radix wraps viewport content in an inline-styled `display: table` div,
            which refuses to shrink below nowrap text (e.g. truncated status lines)
            and pushes cards past the column edge. Force it to block — this scroll
            area is vertical-only, so table shrink-wrap sizing isn't needed. */}
        <ScrollArea className="flex-1 px-2 pt-2 [&_[data-radix-scroll-area-viewport]>div]:!block">
          <div
            // Room for the last card to clear the fade below.
            className={cn('flex flex-col gap-2', (bills.length > 0 || pendingCount > 0) && 'pb-4')}
            ref={(el) => {
              // Get the viewport element (parent of this div) and store it in the shared map
              if (el && el.parentElement && columnScrollViewportRefs && columnIndex !== undefined) {
                columnScrollViewportRefs.current.set(columnIndex, el.parentElement as HTMLDivElement);
              }
            }}
          >
            {/* REAL BILL CARDS */}
            {bills.map((bill, index) =>
              readOnly ? (
                <KanbanCard
                  key={bill.id}
                  ref={(el) => {
                    if (el) billCardRefsToUse.current.set(bill.id, el);
                  }}
                  bill={boardStatusById ? syncCompanionStatus(bill, boardStatusById) : bill}
                  isDragging={false}
                  onCardClick={onCardClick}
                  onUnadopt={onUnadopt}
                  showUnadoptButton={showUnadoptButton}
                  boardMode={boardMode}
                  orgTestimonyState={orgTestimonyBillIds?.has(bill.id) ? 'submitted' : undefined}
                  isTracked={trackedBillIds?.has(bill.id) ?? false}
                  onTrackForSelf={onTrackForSelf}
                  onTrackCompanion={onTrackCompanion}
                  companionOnBoard={!!bill.companion && (boardStatusById?.has(bill.companion.id) ?? false)}
                  companionHref={companionHref}
                  isHighlighted={bill.id === highlightedBillId}
                />
              ) : (
                <Draggable key={bill.id} draggableId={bill.id} index={index}>
                  {(provided, snapshot) => (
                    <KanbanCard
                      ref={(el) => {
                        provided.innerRef(el);
                        if (el) billCardRefsToUse.current.set(bill.id, el);
                      }}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      bill={boardStatusById ? syncCompanionStatus(bill, boardStatusById) : bill}
                      isDragging={snapshot.isDragging}
                      onCardClick={onCardClick}
                      onUnadopt={onUnadopt}
                      showUnadoptButton={showUnadoptButton}
                      boardMode={boardMode}
                      orgTestimonyState={orgTestimonyBillIds?.has(bill.id) ? 'submitted' : undefined}
                      isTracked={trackedBillIds?.has(bill.id) ?? false}
                      onTrackForSelf={onTrackForSelf}
                      onTrackCompanion={onTrackCompanion}
                      companionOnBoard={!!bill.companion && (boardStatusById?.has(bill.companion.id) ?? false)}
                      companionHref={companionHref}
                      isHighlighted={bill.id === highlightedBillId}
                      style={{
                        ...provided.draggableProps.style,
                      }}
                    />
                  )}
                </Draggable>
              )
            )}

            {/* Droppable placeholder goes here */}
            {children}

            {/* PENDING PROPOSALS (using TempBillCard component) */}
            {boardMode !== 'active-boards' && pendingCount > 0 && (
              <div className="mt-2 space-y-2">
                {pendingTempBills.map((tb) => (
                  <TempBillCard
                    key={`pending-${tb.id}`}
                    tempBill={tb}
                    canModerate={canModerate}
                    onApproveTemp={onApproveTemp}
                    onRejectTemp={onRejectTemp}
                    onUndoProposal={onUndoProposal}
                    onTempCardClick={onTempCardClick}
                  />
                ))}
              </div>
            )}

          </div>

          {/* Empty state. The track link lives in the pinned footer below, so
              the body only needs to say the stage is empty. */}
          {!bills.length && pendingCount === 0 && !children && (
            <p className="px-2 py-1 text-sm text-ink/75">{filtered ? 'No matches here.' : 'No bills here yet.'}</p>
          )}
        </ScrollArea>

        {/* Pinned foot of the column, in the column's own tint so the column stays
            one shape. Cards fade out just above it instead of being cut by a
            hard edge. (A strip over the list, not a mask on it: a mask would
            also clip a card being dragged out of the column.) */}
        <div className="relative shrink-0 bg-inherit">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-full h-3 bg-inherit [mask-image:linear-gradient(to_top,black,transparent)]"
          />
          {/* Outside the scroll area, so it is always in reach. Own board, signed
              in: tracking works without an org (it then lands in the user's own
              bills), and phones have no other in-board Track action. It links to
              the search page pre-filtered to this stage. */}
          {user && boardMode === 'own' && (
            <div className="px-2 pb-2 pt-1">
              <Link
                href={columnTrackSearchHref(columnId)}
                // Soft: there is one in every column, and the filled buttons on
                // the cards above are what need doing. The bottom corners follow
                // the column's: 18px, less the 8px between them.
                className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-b-[10px] rounded-t-md bg-paper-raised/60 px-2.5 text-sm font-semibold text-primary transition-colors hover:bg-paper-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:min-h-10"
              >
                <Plus className="h-4 w-4" />
                Track bills at this stage
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }
);

KanbanColumn.displayName = 'KanbanColumn';
