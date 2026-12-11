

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
      ...props
    },
    ref
  ) => {
    const { user } = useAuth();

    // Use shared refs from parent, or create local ones if not provided
    const localBillCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

    const billCardRefsToUse = sharedBillCardRefs || localBillCardRefs;

    const pendingCount = pendingTempBills?.length ?? 0;

    return (
      <div
        ref={ref}
        className={cn(
          // Column width = (viewport − board padding − gaps) / N so an exact
          // number of columns is visible per breakpoint: 2 sm/md, 3 lg (small
          // laptop), 4 xl (laptop), 5 2xl (desktop). Phones show one centered
          // column 2.5rem narrower than the board, leaving a ~0.75rem stub of
          // each neighbour peeking in — the cue that the board scrolls sideways.
          'flex h-full shrink-0 flex-col rounded-[18px]',
          'w-[calc(100vw-3.5rem)] sm:w-[calc((100vw-1.5rem)/2)] md:w-[calc((100vw-3rem)/2)]',
          'lg:w-[calc((100vw-4rem)/3)] xl:w-[calc((100vw-5rem)/4)] 2xl:w-[calc((100vw-6rem)/5)]',
          getColumnPhaseBg(columnId),
          isDraggingOver ? 'ring-2 ring-inset ring-ulu/40' : '',
          className
        )}
        {...props}
      >
        {/* Header: the phase as a small white pill over the step name in the
            headline face, and the count in a white circle. The official
            uppercase title stays available on hover and in the "what does
            this mean" popover. */}
        <div className="px-3 pt-3">
          <div className="flex items-center justify-between gap-2 pb-1" title={title}>
            <div className="min-w-0">
              <span className="inline-block rounded-full bg-paper-raised/75 px-2 py-1 text-[11px] font-semibold leading-none text-ulu">
                {PHASE_LABELS[getLegislativePhase(columnId)]}
              </span>
              <h2 className="mt-1.5 font-display text-lg font-extrabold leading-[22px] tracking-[-0.01em] text-foreground">
                {getColumnStepName(columnId, title)}
              </h2>
            </div>

            <span className="flex shrink-0 items-center gap-1.5 pb-0.5">
              {pendingCount > 0 && (
                <span className="rounded-sm border border-rule-strong bg-paper-raised px-1.5 font-mono text-[11px] font-semibold uppercase leading-[18px] text-muted-foreground">
                  Pending {pendingCount}
                </span>
              )}
              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-paper-raised px-1.5 text-[13px] font-semibold text-foreground" aria-label={`${bills.length} bills`}>
                {bills.length}
              </span>
              {/* Tap/click to reveal what this stage means. */}
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-paper-raised/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`What does "${title}" mean?`}
                    data-page-tour="column-info"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-72" align="end">
                  <span className="eyebrow">{PHASE_LABELS[getLegislativePhase(columnId)]}</span>
                  <h3 className="mb-1 mt-0.5 font-display text-base font-bold">{getColumnStepName(columnId, title)}</h3>
                  <p className="mb-2 docket text-muted-foreground">{title}</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {COLUMN_DESCRIPTIONS[columnId] ?? 'No description available for this stage.'}
                  </p>
                </PopoverContent>
              </Popover>
            </span>
          </div>
        </div>

        {/* Radix wraps viewport content in an inline-styled `display: table` div,
            which refuses to shrink below nowrap text (e.g. truncated status lines)
            and pushes cards past the column edge. Force it to block — this scroll
            area is vertical-only, so table shrink-wrap sizing isn't needed. */}
        <ScrollArea className="flex-1 p-2 [&_[data-radix-scroll-area-viewport]>div]:!block">
          <div
            className="flex flex-col gap-2"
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
            <p className="p-4 text-center text-sm text-muted-foreground">No bills in this stage.</p>
          )}
        </ScrollArea>

        {/* Pinned footer: outside the scroll area, so "Track bills" sits at the
            bottom of the column however long the card list runs, instead of
            waiting at the end of it. Own board, signed in — tracking works
            without an org (it then lands in the user's own bills), and phones
            have no other in-board Track action. It links to the search page
            pre-filtered to this stage. */}
        {user && boardMode === 'own' && (
          <div className="shrink-0 px-2 pb-2">
            <Link
              href={columnTrackSearchHref(columnId)}
              // A dashed "slot" on paper: readable, but quieter than the
              // ʻōlena civic actions on the cards above.
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-rule-strong bg-paper-raised/60 px-2.5 text-sm font-semibold text-primary transition-colors hover:border-solid hover:bg-paper-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9 md:text-xs"
            >
              <Plus className="h-4 w-4" />
              Track bills at this stage
            </Link>
          </div>
        )}
      </div>
    );
  }
);

KanbanColumn.displayName = 'KanbanColumn';
