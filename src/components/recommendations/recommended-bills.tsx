'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ChevronUp, Info, LogIn, Pencil, RefreshCw } from 'lucide-react';
import { LoginLink } from '@/components/auth/login-link';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { BillSearchCard } from '@/components/search/bill-search-card';
import { SessionYearChip } from '@/components/bills/session-year-chip';
import { TrackButton } from '@/components/search/track-button';
import { InterestPickerDialog } from './interest-picker-dialog';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import { cn, formatBillHeadline, formatBillStatusName } from '@/lib/core/utils';
import { FADE_IN, RISE_IN, riseDelay } from '@/lib/core/motion';
import { getColumnPhaseBg } from '@/lib/bills/kanban-columns';
import { getStatusChipClasses } from '@/components/search/status-chip-classes';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import { nextOffset, pageRangeLabel, pageWindow } from '@/lib/bills/recommendation-paging';
import type { RecommendedBill } from '@/types/legislation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const WEEKDAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: HAWAII_TIME_ZONE,
});

/** Short date (e.g. "Tue, Mar 10") of a hearing in Hawaii time, regardless of the viewer's zone. */
function hearingWeekday(iso: string): string | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : WEEKDAY_FORMAT.format(d);
}

/** Inline (phone) cards shown at once; Refresh steps through the rest one by one. */
const INLINE_VISIBLE = 1;

/** Cards the panel lays out before measuring how many fully fit its height. */
const PANEL_WINDOW = 12;

/** Panel gap between cards (px) before any leftover height is shared out. */
const PANEL_GAP = 8;
/** Most extra space (px) added to each gap, so a short list doesn't float apart. */
const PANEL_GAP_EXTRA_MAX = 28;

/** Fade-out length before a hidden section collapses; matches `duration-200`. */
const FADE_OUT_MS = 200;

/** What it matched, plus the hearing date when one is coming up. */
function matchSummary(bill: RecommendedBill): string {
  const weekday = bill.next_hearing_at ? hearingWeekday(bill.next_hearing_at) : null;
  return `${bill.matched.join(' · ')}${weekday ? ` · hearing ${weekday}` : ''}`;
}

function reasonLine(bill: RecommendedBill): string {
  return `matched: ${matchSummary(bill)}`;
}

/**
 * Recommended bills share one tinted surface and a "For you" chip, so they
 * never read as part of the regular results list next to (or below) them.
 */
const SURFACE = 'rounded-xl border bg-card shadow-[0_1px_2px_hsl(var(--ink)/0.08)]';

/** Header icon buttons: compact and tight together so four fit beside the title. */
const HEADER_ICON = 'h-7 w-7 text-muted-foreground';

/** White button that greys on hover — the Show controls (not the teal accent hover). */
export const SHOW_BUTTON =
  'border border-input bg-white text-foreground shadow-sm hover:bg-gray-100 hover:text-foreground';

function ForYouChip() {
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-secondary px-2 text-xs font-semibold text-primary">
      For you
    </span>
  );
}

/**
 * Narrow card for the desktop side panel, sized to its content. Two columns: the
 * bill info (number and status, headline, short description, why it was
 * recommended) takes 5/6, and a full-height Track button takes the last 1/6.
 */
function CompactRecommendation({
  bill,
  onOpenBill,
}: {
  bill: RecommendedBill;
  onOpenBill: (bill: RecommendedBill) => void;
}) {
  const open = () => onOpenBill(bill);
  const summary = matchSummary(bill);
  return (
    <div className="flex overflow-hidden rounded-lg border bg-card shadow-[0_1px_3px_hsl(var(--ink)/0.12)] transition-colors hover:border-rule-strong has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
      <div
        role="button"
        tabIndex={0}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open();
          }
        }}
        aria-label={`View details for ${bill.bill_number}: ${bill.bill_title}`}
        className="w-5/6 min-w-0 cursor-pointer p-3 focus-visible:outline-none"
      >
        {/* Phase-tinted band, as on the result cards. */}
        <div
          className={cn(
            '-mx-3 -mt-3 mb-1 flex min-w-0 items-center gap-1.5 border-b border-ink/10 px-3 py-2',
            bill.dead ? 'bg-lehua-100' : getColumnPhaseBg(bill.bill_status ?? ''),
          )}
        >
          <span className="docket shrink-0 rounded-full bg-card px-2 py-[3px] text-[12px] text-primary">
            {bill.bill_number}
          </span>
          <SessionYearChip year={bill.year} />
          {bill.dead ? (
            <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-transparent bg-card px-2 text-xs font-semibold text-lehua">
              Failed
            </span>
          ) : (
            bill.bill_status && (
              <span
                title={formatBillStatusName(bill.bill_status)}
                className={cn(
                  'inline-flex h-5 min-w-0 items-center rounded-full border px-2 text-xs font-semibold',
                  getStatusChipClasses(bill.bill_status),
                  'border-transparent bg-card',
                )}
              >
                <span className="truncate">{formatBillStatusName(bill.bill_status)}</span>
              </span>
            )
          )}
        </div>

        <div className={cn(bill.dead && 'opacity-60')}>
          <p className="mt-2 line-clamp-2 font-display text-[15px] font-bold leading-5 tracking-[-0.01em]">
            {formatBillHeadline(bill) || bill.bill_title}
          </p>
          {bill.description && (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{bill.description}</p>
          )}
        </div>

        <p
          className="mt-2 truncate text-xs text-primary"
          title={`Recommended because it matched: ${summary}`}
        >
          {summary}
        </p>
      </div>

      {/* Track fills the remaining 1/6 at full card height, icon over label. */}
      <div className="w-1/6 shrink-0 border-l">
        <TrackButton
          billId={bill.id}
          billNumber={bill.bill_number}
          initialTracked={bill.is_tracked}
          compact
          className="h-full w-full flex-col gap-1 rounded-none px-0 text-xs sm:h-full sm:w-full sm:px-0"
        />
      </div>
    </div>
  );
}

/**
 * The one place that explains how recommendations are made, so users know it is
 * plain keyword matching (no AI).
 */
function HowRecommendationsWork() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={HEADER_ICON}
          aria-label="How recommendations work"
          title="How recommendations work"
        >
          <Info className="h-4 w-4" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 text-sm">
        <p className="font-semibold">How recommendations work</p>
        <p className="mt-2 text-muted-foreground">
          We match the topics and keywords you picked against each bill&apos;s title and
          description.
        </p>
        <p className="mt-2 text-muted-foreground">
          Bills with upcoming hearings come first, and bills you already track are left out.
        </p>
      </PopoverContent>
    </Popover>
  );
}

interface RecommendedBillsProps {
  /** 'panel' = desktop side column (compact, all items); 'inline' = phone section above results. */
  variant: 'panel' | 'inline';
  /**
   * Opens the bill's details. Passes the whole bill (not just its id) so the
   * page can show Track in the dialog even when the bill isn't in its search results.
   */
  onOpenBill: (bill: RecommendedBill) => void;
  /** Phones: collapsed to its header bar (the viewer hid it); the page owns the
   *  state. The desktop page removes the panel column instead. */
  hidden?: boolean;
  onHiddenChange?: (hidden: boolean) => void;
}

export function RecommendedBills({ variant, onOpenBill, hidden = false, onHiddenChange }: RecommendedBillsProps) {
  const { user, activeTenant, preferences } = useAuth();
  const tenantId = activeTenant?.tenantId ?? null;
  // Part of the query key, so saving new interests starts a fresh query (no
  // cached data) and the skeleton shows while new matches load, instead of the
  // old matches lingering until the refetch lands.
  const interestsKey = [
    ...(preferences?.interest_topics ?? []),
    '|',
    ...(preferences?.interest_keywords ?? []),
  ].join('\n');
  const [pickerOpen, setPickerOpen] = useState(false);
  // Start of the visible set within the ranked pool; Refresh advances it.
  const [offset, setOffset] = useState(0);
  // Bumped on every Refresh and part of each card's key, so the cards remount
  // and rise in again, even when the same bill comes back around.
  const [refreshCount, setRefreshCount] = useState(0);
  // Panel only: how many cards (of PANEL_WINDOW laid out) fully fit its height.
  const [fitCount, setFitCount] = useState(PANEL_WINDOW);
  // Panel only: leftover height shared between the visible cards' gaps.
  const [extraGap, setExtraGap] = useState(0);
  // Hide fades the section out first, then tells the page to collapse it.
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);
  const handleHide = () => {
    if (closing || !onHiddenChange) return;
    // Phones animate the collapse in place (see the body wrapper below).
    if (!isPanel) {
      onHiddenChange(true);
      return;
    }
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      onHiddenChange(true);
      return;
    }
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      setClosing(false);
      onHiddenChange(true);
    }, FADE_OUT_MS);
  };
  const fitRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const isPanel = variant === 'panel';

  const { data: recs, isLoading, isError, isFetching, refetch } = useQuery({
    // Keyed by org: which tracked bills are left out depends on the active org.
    // Invalidating ['recommendations'] still refreshes every org's entry.
    queryKey: ['recommendations', tenantId, interestsKey],
    queryFn: () => data.recommendations.get({ tenantId }),
    enabled: !!user,
  });

  // New interests mean a new ranked pool: start again from the top.
  useEffect(() => {
    setOffset(0);
  }, [interestsKey]);

  const total = recs?.items.length ?? 0;
  // The panel lays out a full window and hides whatever doesn't fully fit, since
  // cards vary in height; phones show a fixed count.
  const windowSize = isPanel ? PANEL_WINDOW : INLINE_VISIBLE;
  const visible = recs ? pageWindow(recs.items, offset, windowSize) : [];
  const visibleCount = isPanel ? Math.min(fitCount, visible.length) : windowSize;
  const visibleKey = visible.map((b) => b.id).join(',');

  // Count cards whose bottom edge is inside the panel. Hiding the rest uses
  // `invisible` (layout unchanged), so measuring never feeds back into itself.
  // Measured from card HEIGHTS plus the base gap, never positions, so the
  // extra gap applied afterwards can't change the count (no feedback loop).
  // Whatever height is left over is shared between the visible cards' gaps,
  // up to a cap, so the column is filled rather than empty at the bottom.
  const measureFit = useCallback(() => {
    const container = fitRef.current;
    const list = listRef.current;
    if (!container || !list) return;
    const room = container.clientHeight;
    let used = 0;
    let count = 0;
    for (const child of Array.from(list.children) as HTMLElement[]) {
      const next = used + (count > 0 ? PANEL_GAP : 0) + child.offsetHeight;
      if (next > room) break;
      used = next;
      count++;
    }
    const fit = Math.max(1, count);
    setFitCount(fit);
    setExtraGap(fit > 1 ? Math.min(PANEL_GAP_EXTRA_MAX, Math.floor((room - used) / (fit - 1))) : 0);
  }, []);

  useLayoutEffect(() => {
    if (isPanel) measureFit();
  }, [isPanel, measureFit, visibleKey]);

  useEffect(() => {
    const el = fitRef.current;
    if (!isPanel || !el) return;
    const observer = new ResizeObserver(measureFit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isPanel, measureFit]);

  // No scrolling: Refresh is how a user sees more. It moves to the next set and
  // refetches, so newly tracked bills drop out and new matches come in.
  const handleRefresh = () => {
    setOffset((o) => nextOffset(o, visibleCount, total));
    setRefreshCount((n) => n + 1);
    void refetch();
  };

  const collapsed = !isPanel && hidden;
  const header = collapsed ? (
    <div className="flex items-center">
      <h2 className="mr-1 min-w-0 flex-1 truncate whitespace-nowrap text-sm font-semibold">
        Recommended for you
      </h2>
      <Button
        size="sm"
        className={cn(SHOW_BUTTON, 'h-8 px-2.5')}
        onClick={() => onHiddenChange?.(false)}
        aria-expanded={false}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        Show
      </Button>
    </div>
  ) : (
    <div className="mb-3 flex items-center">
      <h2 className="mr-1 min-w-0 flex-1 truncate whitespace-nowrap text-sm font-semibold">
        Recommended for you
      </h2>
      <HowRecommendationsWork />
      {user && (
        <>
          <Button
            variant="ghost"
            size="icon"
            className={HEADER_ICON}
            aria-label="Edit interests"
            title="Edit interests"
            onClick={() => setPickerOpen(true)}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
        </>
      )}
      {onHiddenChange && (
        <Button
          variant="ghost"
          size="icon"
          className={HEADER_ICON}
          aria-label="Hide recommendations"
          title="Hide recommendations"
          aria-expanded={true}
          onClick={handleHide}
        >
          {/* The panel sits at the right edge, so it tucks away rightward;
              on phones the inline section folds up. */}
          {isPanel
            ? <ChevronRight className="h-4 w-4" aria-hidden="true" />
            : <ChevronUp className="h-4 w-4" aria-hidden="true" />}
        </Button>
      )}
    </div>
  );

  // Below the list on both layouts: how many there are and which are showing,
  // plus Refresh to step to the next set (there's no scrolling).
  const hasList = !!user && !isError && !!recs && recs.hasInterests && recs.items.length > 0;
  const footer = hasList ? (
    <div className={cn('flex shrink-0 items-center gap-2', isPanel ? 'mt-2 border-t pt-2' : 'mt-2')}>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {pageRangeLabel(offset, visibleCount, total)} recommended
      </p>
      <Button
        variant="ghost"
        size="sm"
        className="ml-auto h-8 px-2 text-muted-foreground"
        aria-label="Refresh recommendations"
        disabled={isFetching}
        onClick={handleRefresh}
      >
        <RefreshCw className={cn('h-4 w-4', isFetching && 'animate-spin')} aria-hidden="true" />
        Refresh
      </Button>
    </div>
  ) : null;

  let body: React.ReactNode;
  if (!user) {
    // Signed-out invitation: medallion, what you get, one clear action. In the
    // panel it centers in the full column; inline it sits compactly.
    body = (
      <div
        className={cn(
          'flex flex-col items-center text-center',
          isPanel ? 'h-full justify-center px-2' : 'py-3',
        )}
      >
        <p className="font-display text-base font-bold tracking-[-0.01em]">See bills that relate to you</p>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">
          Login, choose a few topics you care about, and we&apos;ll surface bills that relate to them.
        </p>
        <Button asChild size="sm" variant="act" className="mt-4">
          <LoginLink>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Login
          </LoginLink>
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">
          New here?{' '}
          <Link href="/register" className="font-medium text-foreground underline-offset-4 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    );
  } else if (isError) {
    body = (
      <p role="status" className="text-sm text-muted-foreground">
        Couldn&apos;t load recommendations.
      </p>
    );
  } else if (isLoading || !recs) {
    body = (
      <div role="status" aria-live="polite" className="space-y-2">
        <p className="text-xs text-muted-foreground">Finding bills for you…</p>
        <Skeleton className={isPanel ? 'h-20 w-full' : 'h-28 w-full'} />
        <Skeleton className={isPanel ? 'h-20 w-full' : 'h-28 w-full'} />
        {isPanel && <Skeleton className="h-20 w-full" />}
      </div>
    );
  } else if (!recs.hasInterests || recs.items.length === 0) {
    body = (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          {recs.hasInterests
            ? 'No current bills match your interests yet'
            : 'Pick a few interests to see bills for you'}
        </p>
        {!recs.hasInterests && (
          <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
            Pick interests
          </Button>
        )}
      </div>
    );
  } else if (isPanel) {
    body = (
      <ul ref={listRef} className="relative flex flex-col" style={{ rowGap: PANEL_GAP + extraGap }}>
        {visible.map((bill, i) => {
          const hidden = i >= visibleCount;
          return (
            <li
              key={`${refreshCount}-${bill.id}`}
              className={cn(RISE_IN, hidden && 'invisible')}
              style={riseDelay(i)}
              aria-hidden={hidden || undefined}
            >
              <CompactRecommendation bill={bill} onOpenBill={onOpenBill} />
            </li>
          );
        })}
      </ul>
    );
  } else {
    body = (
      <>
        <ul className="space-y-3">
          {visible.map((bill) => (
            <li key={`${refreshCount}-${bill.id}`} className={RISE_IN}>
              <BillSearchCard
                bill={bill}
                query=""
                onCardClick={() => onOpenBill(bill)}
                badge={<ForYouChip />}
                footer={<p className="mt-2 text-xs text-muted-foreground">{reasonLine(bill)}</p>}
              />
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <section
      aria-label="Recommended for you"
      // Fades in on mount, so Show eases the section back rather than popping it.
      className={cn(
        SURFACE,
        FADE_IN,
        collapsed ? 'px-3 py-1.5' : 'p-3',
        'transition-[opacity,padding] duration-200 motion-reduce:transition-none',
        closing && 'pointer-events-none opacity-0',
        isPanel && 'flex h-full flex-col',
      )}
    >
      {header}
      {isPanel ? (
        // Fills the panel's remaining height; cards that don't fit wait for Refresh.
        <>
          <div ref={fitRef} className="min-h-0 flex-1 overflow-hidden">
            {body}
          </div>
          {footer}
        </>
      ) : (
        // Phones: the body's height eases between 0 and its content (grid
        // rows 0fr <-> 1fr) and fades, so hiding slides the results up and
        // Show slides them back down.
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            collapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100',
          )}
          aria-hidden={collapsed || undefined}
          inert={collapsed || undefined}
        >
          <div className="min-h-0 overflow-hidden">
            {body}
            {footer}
          </div>
        </div>
      )}
      {user && <InterestPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} />}
    </section>
  );
}
