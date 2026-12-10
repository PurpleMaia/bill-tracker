'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  FileText,
  Loader2,
  MoreVertical,
  PenLine,
  Trash2,
  UserRound,
  XCircle,
} from 'lucide-react';
import { cn, formatBillStatusName } from '@/lib/core/utils';
import { RISE_IN, riseDelay } from '@/lib/core/motion';
import { data } from '@/lib/data-client';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useTestimonyOpportunities } from '@/hooks/use-testimony-opportunities';
import { closesInLabel, type HearingHighlight } from '@/lib/testimony/hearing-highlights';
import { toast } from '@/hooks/use-toast';
import { tiptapPlainText } from '@/lib/testimony/tiptap-text';
import { getDraftEligibility, isTestimonyUrgent } from '@/lib/testimony/testimony-eligibility';
import { HAWAII_TIME_ZONE, getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { getNextDeadline } from '@/lib/bills/dead-bill';
import { groupByBill } from '@/lib/testimony/testimony-round';
import type { DeadlineEntry } from '@/lib/bills/dead-bill';
import type { BillStatus } from '@/db/types';
import type { TestimonyListItem, TestimonyPosition, TestimonyProspect } from '@/types/testimony';
// Switchable session calendar (respects NEXT_PUBLIC_DEMO_DEADLINES), matching the
// card / dialog / spreadsheet. Previously this view hardcoded the real 2026
// calendar, so it ignored demo mode and closed testimony once the real session ended.
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { TestimoniesSidebar } from './testimonies-sidebar';
import { MobileHelpSheet } from '@/components/take-action/mobile-help-sheet';
import { ScrollToTopButton } from '@/components/main/scroll-to-top-button';
import { NewTestimonyButton } from './new-testimony-dialog';
import { TestimonyFilterTabs } from './testimony-filter-tabs';
import { FROM_TESTIMONY, TESTIMONY_FILTER_HREFS } from '@/lib/take-action/routes';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';

export type TestimoniesFilter = 'hearings' | 'toWrite' | 'drafts' | 'submitted';

interface DecoratedTestimony {
  item: TestimonyListItem;
  isDraft: boolean;
  /** Hearing datetime parsed from the latest status update, if one is scheduled. */
  hearingAt: Date | null;
  /** 'due now' / 'due in 36h' / 'due in 3d' — null when no hearing countdown applies. */
  countdown: string | null;
  /** Deadline (hearing minus 24h) is now or within 48 hours. */
  urgent: boolean;
  /** Fallback context when no hearing is scheduled: the bill's next session deadline. */
  nextDeadline: DeadlineEntry | null;
  /** The draft can no longer be submitted (hearing passed, bill enacted/dead, decking passed). */
  closed: boolean;
  /** Why it's closed, for the card ('' when open; null when the Dead badge already explains). */
  closedNote: string | null;
}

function decorate(item: TestimonyListItem, now: Date): DecoratedTestimony {
  const isDraft = item.submittedAt === null;

  let hearingAt: Date | null = null;
  let countdown: string | null = null;
  let urgent = false;
  let nextDeadline: DeadlineEntry | null = null;
  let closed = false;
  let closedNote: string | null = null;

  if (isDraft && !item.isCurrentRound) {
    // An earlier round's draft: the bill's latest hearing notice belongs to a
    // later round, so its countdown/urgency must not show on this testimony.
    closed = true;
    closedNote = item.dead ? null : `That hearing has passed — the bill is now at ${item.currentRoundLabel}`;
  } else if (isDraft) {
    // The draft rule, not the public window: a draft for the next committee
    // isn't "closed" just because that committee hasn't scheduled its hearing.
    const eligibility = getDraftEligibility({
      dead: item.dead,
      billStatus: item.billStatus as BillStatus,
      committeeAssignment: item.committeeAssignment,
      deadlines: deadlinesForYear(item.year),
      today: now.toISOString().split('T')[0],
      latestStatusText: item.latestStatusText,
      billYear: item.year,
    });

    if (!eligibility.allowed) {
      closed = true;
      // The Dead badge already explains dead bills — no need to say it twice.
      closedNote = item.dead ? null : eligibility.reason;
    } else {
      // Only a hearing the bill is scheduled for now counts. A bill waiting on
      // its next committee still carries the previous committee's notice in
      // its latest line; that hearing passing doesn't close a draft for the next one.
      const deadline = isTestimonyUrgent(item.billStatus as BillStatus)
        ? getTestimonyDeadline({
            billStatus: item.billStatus as BillStatus,
            latestStatusText: item.latestStatusText,
            now,
          })
        : { hearingAt: null, countdown: null, urgent: false, hearingPassed: false };
      hearingAt = deadline.hearingAt;
      countdown = deadline.countdown;
      urgent = deadline.urgent;
      if (deadline.hearingPassed && deadline.hearingAt) {
        closed = true;
        closedNote = `Hearing held ${formatHearing(deadline.hearingAt)} — submission window closed`;
      }
    }

    if (!closed && !countdown && item.committeeAssignment) {
      nextDeadline = getNextDeadline(
        item.billNumber,
        item.billStatus as BillStatus,
        item.committeeAssignment,
        deadlinesForYear(item.year),
        now.toISOString().split('T')[0],
      );
    }
  }

  return { item, isDraft, hearingAt, countdown, urgent, nextDeadline, closed, closedNote };
}

interface DecoratedProspect {
  item: TestimonyProspect;
  hearingAt: Date | null;
  countdown: string | null;
  urgent: boolean;
  /** No hearing yet: the next session deadline the bill must clear, for context. */
  nextDeadline: DeadlineEntry | null;
}

/**
 * Null when the bill's scheduled hearing has already happened — nothing
 * actionable to show. Only a current scheduled hearing counts: a bill waiting
 * on its next committee still carries the previous committee's (passed)
 * hearing in its latest line, and stays draftable.
 */
function decorateProspect(item: TestimonyProspect, now: Date): DecoratedProspect | null {
  const deadline = item.scheduled
    ? getTestimonyDeadline({
        billStatus: item.billStatus as BillStatus,
        latestStatusText: item.latestStatusText,
        now,
      })
    : { hearingAt: null, countdown: null, urgent: false, hearingPassed: false };
  if (deadline.hearingPassed) return null;
  const nextDeadline =
    !item.scheduled && item.committeeAssignment
      ? getNextDeadline(
          item.billNumber,
          item.billStatus as BillStatus,
          item.committeeAssignment,
          deadlinesForYear(item.year),
          now.toISOString().split('T')[0],
        )
      : null;
  return {
    item,
    hearingAt: deadline.hearingAt,
    countdown: deadline.countdown,
    urgent: deadline.urgent,
    nextDeadline,
  };
}

/** Hearings first (soonest leading), then bills still waiting for one, by bill number. */
function compareProspects(a: DecoratedProspect, b: DecoratedProspect): number {
  if (a.item.scheduled !== b.item.scheduled) return a.item.scheduled ? -1 : 1;
  const byHearing = (a.hearingAt?.getTime() ?? Infinity) - (b.hearingAt?.getTime() ?? Infinity);
  if (byHearing !== 0 && !Number.isNaN(byHearing)) return byHearing;
  return a.item.billNumber.localeCompare(b.item.billNumber, undefined, { numeric: true });
}

/**
 * Actionable drafts first, closest testimony deadline leading; no-hearing
 * drafts by last edit; closed drafts sink to the bottom.
 */
function compareDrafts(a: DecoratedTestimony, b: DecoratedTestimony): number {
  if (a.closed !== b.closed) return a.closed ? 1 : -1;
  const aDeadline = a.countdown && a.hearingAt ? a.hearingAt.getTime() : Infinity;
  const bDeadline = b.countdown && b.hearingAt ? b.hearingAt.getTime() : Infinity;
  if (aDeadline !== bDeadline) return aDeadline - bDeadline;
  return (b.item.updatedAt ?? '').localeCompare(a.item.updatedAt ?? '');
}

export function TestimoniesView({ filter: routeFilter }: { filter: TestimoniesFilter }) {
  const { user, activeTenant, loading: authLoading } = useAuth();
  const tenantId = activeTenant?.tenantId ?? null;

  // The pills switch the list in place, like Contact Legislators: state, not
  // navigation, so the heading and sidebar stay put and only the list rises
  // in. The URL still follows (replaceState) so refresh and shared links
  // land on the same pill, without stacking history entries per click.
  const [filter, setFilter] = useState<TestimoniesFilter>(routeFilter);
  const selectFilter = (next: TestimoniesFilter) => {
    setFilter(next);
    window.history.replaceState(null, '', TESTIMONY_FILTER_HREFS[next]);
  };
  // Coarse clock so countdowns/urgency/closed states stay live while the
  // page sits open — deadline info frozen at mount time would silently lie.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // "Hearings" and "To write" come from the board's bills (same list and scope
  // as Contact Legislators: My Bills / All Bills, active org).
  const { prospects, hearings, ready, testimonies } = useTestimonyOpportunities(now);
  const { items, error, refetch, removeItem } = testimonies;
  const team = useTeamTestimonies(user?.id ?? null, tenantId);

  // Drafts and Submitted list the user's own testimony plus, in an org, what
  // teammates wrote for it — one card per bill per writer.
  const { needed, ownDrafts, ownSubmitted, drafts, submitted } = useMemo(() => {
    const own = (items ?? []).map((item) => decorate(item, now));
    const teammates = (team.items ?? []).map((item) => decorate(item, now));
    const ownDrafts = own.filter((d) => d.isDraft);
    const ownSubmitted = own.filter((d) => !d.isDraft);
    return {
      needed: prospects
        .map((prospect) => decorateProspect(prospect, now))
        .filter((p): p is DecoratedProspect => p !== null)
        .sort(compareProspects),
      ownDrafts,
      ownSubmitted,
      drafts: [...ownDrafts, ...teammates.filter((d) => d.isDraft)].sort(compareDrafts),
      submitted: [...ownSubmitted, ...teammates.filter((d) => !d.isDraft)].sort(compareSubmitted),
    };
  }, [items, team.items, prospects, now]);

  const counts =
    !ready
      ? null
      : {
          hearings: hearings.length,
          toWrite: needed.length,
          drafts: cardCount(drafts),
          submitted: cardCount(submitted),
        };
  // Teammates' testimony is still loading (Drafts and Submitted wait for it so cards don't jump).
  const teamPending = !!tenantId && team.items === null && !team.error;

  const dueSoonCount = ownDrafts.filter((d) => d.urgent).length;
  const hearingCount = needed.filter((p) => p.item.scheduled).length;
  const hasAnything = (items?.length ?? 0) > 0 || needed.length > 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 md:py-8">
      {/* Page heading + summary */}
      <div className={cn('mb-6', RISE_IN)}>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{tenantId ? 'Testimonies' : 'Your Testimonies'}</h1>
          <div className="flex shrink-0 items-center gap-2">
            <MobileHelpSheet
              title="How testimony works"
              description="The steps to submit, the official how-to video, and this session's deadlines."
            >
              <TestimoniesSidebar />
            </MobileHelpSheet>
            {user && <NewTestimonyButton />}
          </div>
        </div>
        {items !== null && hasAnything && (
          <p className="mt-1 text-sm text-muted-foreground">
            {needed.length > 0 && (
              <span className={cn(hearingCount > 0 && 'font-medium text-ochre')}>
                {needed.length} bill{needed.length === 1 ? '' : 's'} to testify on
                {hearingCount > 0 && <> ({hearingCount} with a hearing)</>} ·{' '}
              </span>
            )}
            {ownDrafts.length} draft{ownDrafts.length === 1 ? '' : 's'}
            {dueSoonCount > 0 && (
              <span className="font-medium text-red-600"> · {dueSoonCount} due soon</span>
            )}
            <span> · {ownSubmitted.length} submitted</span>
          </p>
        )}
        {user && (
          <TestimonyFilterTabs
            filter={filter}
            onSelect={selectFilter}
            counts={counts}
            className="mt-3"
          />
        )}
      </div>

      {/* Testimony list grounded left; guide rail fills the right */}
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          {authLoading || (user && (items === null || (filter !== 'drafts' && filter !== 'submitted' ? !ready : teamPending)) && !error) ? (
            <ListSkeleton />
          ) : !user ? (
            <EmptyState
              icon={FileText}
              title="Login to see your testimonies"
              description="Your testimony drafts and submissions are tied to your account."
            />
          ) : error ? (
            <EmptyState
              icon={AlertCircle}
              title="Couldn't load your testimonies"
              description={error}
              action={{ label: 'Try again', onClick: refetch }}
            />
          ) : (
            <TooltipProvider delayDuration={300}>
              {/* Keyed by filter: a pill switch remounts just the list, replaying its rise-in. */}
              <FilteredList
                key={filter}
                filter={filter}
                onSelectFilter={selectFilter}
                hearings={hearings}
                now={now}
                needed={needed}
                drafts={drafts}
                submitted={submitted}
                onDeleted={removeItem}
                ownDraftCount={ownDrafts.length}
                teamError={team.error}
                onRetryTeam={team.refetch}
                tenantId={tenantId}
              />
            </TooltipProvider>
          )}
        </div>

        <aside
          className={cn('hidden shrink-0 lg:sticky lg:top-24 lg:block lg:w-80', RISE_IN)}
          style={riseDelay(2)}
          aria-label="Testimony help"
        >
          <TestimoniesSidebar />
        </aside>
      </div>

      <ScrollToTopButton label="Scroll back to top" />
    </div>
  );
}

function FilteredList({
  filter,
  onSelectFilter,
  hearings,
  now,
  needed,
  drafts,
  submitted,
  onDeleted,
  ownDraftCount,
  teamError,
  onRetryTeam,
  tenantId,
}: {
  filter: TestimoniesFilter;
  onSelectFilter: (filter: TestimoniesFilter) => void;
  hearings: HearingHighlight[];
  now: Date;
  needed: DecoratedProspect[];
  drafts: DecoratedTestimony[];
  submitted: DecoratedTestimony[];
  onDeleted: (testimonyId: string) => void;
  /** The user's own drafts (To write's empty state points at them). */
  ownDraftCount: number;
  /** Loading teammates' testimony failed; the lists show the user's own only. */
  teamError: string | null;
  onRetryTeam: () => void;
  tenantId: string | null;
}) {
  if (filter === 'hearings') {
    if (hearings.length === 0) {
      return (
        <EmptyState
          icon={CalendarClock}
          title="No hearings coming up"
          description="When a committee schedules a hearing for a bill on your board, it shows up here with the time left to submit testimony."
          action={needed.length > 0 ? { label: 'See bills to write for', onClick: () => onSelectFilter('toWrite') } : undefined}
        />
      );
    }
    return (
      <ul className="space-y-3" aria-label="Upcoming hearings">
        {hearings.map((hearing, i) => (
          <li key={hearing.billId} className={RISE_IN} style={riseDelay(i)}>
            <HearingBanner hearing={hearing} now={now} />
          </li>
        ))}
      </ul>
    );
  }

  if (filter === 'toWrite') {
    if (needed.length === 0) {
      return (
        <EmptyState
          icon={FilePlus2}
          title="Nothing to write right now"
          description="Bills on your board show up here while they're open to public testimony and you haven't started one for their current committee."
          action={ownDraftCount > 0 ? { label: 'View your drafts', onClick: () => onSelectFilter('drafts') } : undefined}
          cta={ownDraftCount > 0 ? undefined : { href: '/tracker', label: 'Go to Your Tracker' }}
        />
      );
    }
    return (
      <ul className="space-y-3" aria-label="Bills to write testimony for">
        {needed.map((prospect, i) => (
          <li key={prospect.item.billId} className={RISE_IN} style={riseDelay(i)}>
            <ProspectCard prospect={prospect} />
          </li>
        ))}
      </ul>
    );
  }

  const teamNote = teamError ? (
    <p className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
      <AlertCircle className="h-3.5 w-3.5" />
      Couldn&rsquo;t load your organization&rsquo;s testimony — showing yours only.
      <button type="button" onClick={onRetryTeam} className="font-medium text-foreground underline underline-offset-2">
        Try again
      </button>
    </p>
  ) : null;

  if (filter === 'drafts') {
    return drafts.length === 0 ? (
      <>
        {teamNote}
        <EmptyState
          icon={PenLine}
          title="No drafts in progress"
          description={
            tenantId
              ? 'Pick a bill under To write to start one. Drafts save automatically and show up here, along with drafts others in your organization are writing.'
              : 'Pick a bill under To write to start one — drafts save automatically and show up here.'
          }
          action={{ label: 'See bills to write for', onClick: () => onSelectFilter('toWrite') }}
        />
      </>
    ) : (
      <>
        {teamNote}
        <TestimonyCardList entries={drafts} onDeleted={onDeleted} tenantId={tenantId} />
      </>
    );
  }

  return submitted.length === 0 ? (
    <>
      {teamNote}
      <EmptyState
        icon={Check}
        title="Nothing submitted yet"
        description={
          tenantId
            ? 'When you or someone in your organization marks a testimony as submitted on the capitol site, it will appear here.'
            : 'When you mark a testimony as submitted on the capitol site, it will appear here.'
        }
        action={{ label: 'View drafts', onClick: () => onSelectFilter('drafts') }}
      />
    </>
  ) : (
    <>
      {teamNote}
      <TestimonyCardList entries={submitted} onDeleted={onDeleted} tenantId={tenantId} />
    </>
  );
}

const HEARING_DAY = new Intl.DateTimeFormat('en-US', { day: 'numeric', timeZone: HAWAII_TIME_ZONE });
const HEARING_WEEKDAY_SHORT = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: HAWAII_TIME_ZONE });
const HEARING_MONTH = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: HAWAII_TIME_ZONE });
const HEARING_WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: HAWAII_TIME_ZONE });
const HEARING_TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE });

/**
 * One upcoming hearing, called out: the date, who hears the bill and when, and
 * the time left to submit testimony (due 24 hours before), with the next step —
 * write, continue the draft, or view what was submitted.
 */
function HearingBanner({ hearing, now }: { hearing: HearingHighlight; now: Date }) {
  const { billId, billNumber, billLabel, hearingAt, committee, urgent, testimony } = hearing;
  const [navigating, setNavigating] = useState(false);
  const href = testimony
    ? `/bills/${billId}/testimony?from=${FROM_TESTIMONY}&t=${testimony.id}`
    : `/bills/${billId}/testimony?from=${FROM_TESTIMONY}&round=current`;
  const action = !testimony ? 'Write testimony' : testimony.submitted ? 'View testimony' : 'Continue draft';

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-ochre/25 bg-ochre-soft/70 p-4">
      <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
        <div className="w-12 shrink-0 text-center" aria-hidden="true">
          <div className="text-3xl font-bold leading-none tracking-tight">{HEARING_DAY.format(hearingAt)}</div>
          <div className="mt-1 whitespace-nowrap text-xs font-medium text-ochre">
            {HEARING_WEEKDAY_SHORT.format(hearingAt)} · {HEARING_MONTH.format(hearingAt)}
          </div>
        </div>
        <div className="h-12 w-px shrink-0 bg-ochre/30" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-base font-semibold leading-snug sm:text-lg">
            {committee ?? 'Committee'} hears {billNumber} {HEARING_WEEKDAY.format(hearingAt)} at{' '}
            {HEARING_TIME.format(hearingAt)}
            <span className="sr-only"> ({formatHearing(hearingAt)})</span>
          </p>
          {billLabel && <p className="line-clamp-1 text-sm text-muted-foreground">{billLabel}</p>}
          <p className="mt-0.5 text-sm text-muted-foreground">
            {testimony?.submitted ? (
              <span className="inline-flex items-center gap-1 text-green-700">
                <Check className="h-3.5 w-3.5" />
                Testimony submitted
              </span>
            ) : (
              <>
                Testimony is due 24 hours before.{' '}
                <span className={cn('whitespace-nowrap font-mono text-xs font-medium', urgent ? 'text-red-700' : 'text-ochre')}>
                  {closesInLabel(hearingAt, now)}
                </span>
              </>
            )}
          </p>
        </div>
      </div>
      <Button
        asChild
        size="sm"
        variant={testimony?.submitted ? 'outline' : 'default'}
        className="h-9 w-full shrink-0 sm:w-auto"
      >
        <Link
          href={href}
          onClick={(e) => {
            if (!isModifiedClick(e)) setNavigating(true);
          }}
        >
          {navigating && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          {action}
          <span className="sr-only"> for {billNumber}</span>
        </Link>
      </Button>
    </div>
  );
}

/** Cards in a section — one per bill, however many hearing rounds it has. */
/** One card per bill per writer (the user's own, or a teammate's). */
function cardKey(item: TestimonyListItem): string {
  return `${item.billId}|${item.authorId}`;
}

function cardCount(entries: DecoratedTestimony[]): number {
  return new Set(entries.map((entry) => cardKey(entry.item))).size;
}

/** Newest submission first. */
function compareSubmitted(a: DecoratedTestimony, b: DecoratedTestimony): number {
  return (b.item.submittedAt ?? '').localeCompare(a.item.submittedAt ?? '');
}

/**
 * Teammates' testimonies for the active org (not the user's own), refetched
 * when the user or org changes and whenever the view mounts.
 */
function useTeamTestimonies(userId: string | null, tenantId: string | null) {
  const [items, setItems] = useState<TestimonyListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setItems(null);
    setError(null);
    if (!userId || !tenantId) return;
    let cancelled = false;
    data.testimony
      .listTeam(tenantId)
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load your team's testimony");
      });
    return () => {
      cancelled = true;
    };
  }, [userId, tenantId, attempt]);
  return { items, error, refetch: () => setAttempt((n) => n + 1) };
}

function TestimonyCardList({
  entries,
  onDeleted,
  staggerFrom = 0,
  tenantId = null,
}: {
  entries: DecoratedTestimony[];
  onDeleted: (testimonyId: string) => void;
  /** Cards in the sections above, so the cascade runs top to bottom across
   *  sections instead of every section starting at once. */
  staggerFrom?: number;
  /** Active org, for reading a teammate's testimony (Copy). */
  tenantId?: string | null;
}) {
  // One card per bill per writer; a bill with several hearing-round testimonies gets round pills.
  const groups = groupByBill(entries.map((entry) => ({ billId: cardKey(entry.item), entry })));
  return (
    <ul className="space-y-3">
      {groups.map((group, i) => (
        <li key={group.billId} className={RISE_IN} style={riseDelay(staggerFrom + i)}>
          <TestimonyCard entries={group.items.map((g) => g.entry)} onDeleted={onDeleted} tenantId={tenantId} />
        </li>
      ))}
    </ul>
  );
}

/** True for cmd/ctrl/shift/middle clicks — the browser opens a new tab, we stay put. */
function isModifiedClick(event: React.MouseEvent): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

/** The card's right-aligned action label, swapping to a spinner once navigation starts. */
function CardActionLabel({ label, navigating }: { label: string; navigating: boolean }) {
  return (
    <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary">
      {navigating ? (
        <>
          Opening…
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        </>
      ) : (
        <>
          {label}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </>
      )}
    </span>
  );
}

/** Countdown pill + hearing datetime, shared by testimony and prospect cards. */
function HearingCountdown({
  hearingAt,
  countdown,
  urgent,
}: {
  hearingAt: Date;
  countdown: string;
  urgent: boolean;
}) {
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              'inline-flex cursor-default items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium',
              urgent
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-amber-200 bg-amber-50 text-amber-700',
            )}
          >
            <CalendarClock className="h-3 w-3" />
            {capitalize(countdown)}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-60">
          Testimony must be submitted at least 24 hours before the hearing.
        </TooltipContent>
      </Tooltip>
      <span className="text-xs text-muted-foreground">Hearing {formatHearing(hearingAt)}</span>
    </>
  );
}

/**
 * A tracked bill open to testimony with none started for its current round —
 * dashed border signals "not yet created"; the card starts a new draft. Amber
 * (red when urgent) once a hearing is scheduled, neutral while it waits for one.
 */
function ProspectCard({ prospect }: { prospect: DecoratedProspect }) {
  const { item, hearingAt, countdown, urgent, nextDeadline } = prospect;
  const billLabel = item.nickname || item.billTitle || '';
  const [navigating, setNavigating] = useState(false);

  return (
    <div
      className={cn(
        'group relative flex rounded-lg border border-dashed bg-card text-card-foreground transition-all duration-200',
        !item.scheduled ? 'border-border' : urgent ? 'border-red-300' : 'border-amber-300',
        'hover:shadow-md hover:-translate-y-px focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
        navigating && 'opacity-70',
      )}
    >
      <div className="flex items-start p-4 pr-0">
        <span
          className={cn(
            'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
            !item.scheduled
              ? 'bg-muted text-muted-foreground'
              : urgent
                ? 'bg-red-100 text-red-700 ring-2 ring-red-200'
                : 'bg-amber-100 text-amber-700',
          )}
        >
          {urgent && (
            <span
              className="absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-40 motion-safe:animate-ping"
              aria-hidden="true"
            />
          )}
          {item.scheduled ? <CalendarClock className="relative h-4 w-4" /> : <PenLine className="relative h-4 w-4" />}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/bills/${item.billId}/testimony?from=${FROM_TESTIMONY}&round=current`}
              onClick={(e) => {
                if (!isModifiedClick(e)) setNavigating(true);
              }}
              className="text-sm font-semibold tracking-tight after:absolute after:inset-0 focus-visible:outline-none"
            >
              {item.billNumber}
              <span className="sr-only"> — start testimony</span>
            </Link>
            {item.year && (
              <Badge variant="secondary" className="h-4 rounded-md px-1 text-xs text-muted-foreground">
                {item.year}
              </Badge>
            )}
            <span className="text-xs text-muted-foreground">
              {formatBillStatusName(item.billStatus)}
            </span>
          </div>
          {billLabel && (
            <p className="mt-0.5 line-clamp-2 sm:line-clamp-1 text-sm text-muted-foreground">{billLabel}</p>
          )}
        </div>

        {item.description && (
          <p className="line-clamp-1 text-sm leading-relaxed text-foreground/80">
            {item.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {countdown && hearingAt ? (
            <HearingCountdown hearingAt={hearingAt} countdown={countdown} urgent={urgent} />
          ) : item.scheduled ? (
            <span className="text-xs text-muted-foreground">
              Hearing scheduled — time not posted yet
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              No hearing yet — you can start a draft now
              {nextDeadline && (
                <> · Next deadline: {nextDeadline.name} · {formatDate(nextDeadline.date + 'T00:00:00')}</>
              )}
            </span>
          )}

          <CardActionLabel label="Start testimony" navigating={navigating} />
        </div>
      </div>
    </div>
  );
}

function TestimonyCard({
  entries,
  onDeleted,
  tenantId,
}: {
  /** This bill's testimonies in this section — one per hearing round. */
  entries: DecoratedTestimony[];
  onDeleted: (testimonyId: string) => void;
  tenantId: string | null;
}) {
  const [selectedId, setSelectedId] = useState(entries[0].item.id);
  // Falls back to the first round when the selected one is deleted or filtered out.
  const entry = entries.find((e) => e.item.id === selectedId) ?? entries[0];
  const { item, isDraft, hearingAt, countdown, urgent, nextDeadline, closed, closedNote } = entry;
  const billLabel = item.nickname || item.billTitle || '';
  const [navigating, setNavigating] = useState(false);

  return (
    <div
      className={cn(
        'group relative flex rounded-lg border bg-card text-card-foreground shadow-sm transition-all duration-200',
        'hover:shadow-md hover:-translate-y-px focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
        navigating && 'opacity-70',
      )}
    >
      {/* State medallion */}
      <div className="flex items-start p-4 pr-0">
        <StateMedallion isDraft={isDraft} urgent={urgent} dead={item.dead} closed={closed} />
      </div>

      <div className={cn('flex min-w-0 flex-1 flex-col gap-2 p-4', item.dead && 'opacity-60')}>
        {/* Bill identity + position */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Stretched link — the whole card navigates to the testimony writer */}
              <Link
                href={`/bills/${item.billId}/testimony?from=${FROM_TESTIMONY}&t=${item.id}`}
                onClick={(e) => {
                  if (!isModifiedClick(e)) setNavigating(true);
                }}
                className="text-sm font-semibold tracking-tight after:absolute after:inset-0 focus-visible:outline-none"
              >
                {item.billNumber}
                <span className="sr-only">
                  {!item.mine && ` — ${item.writtenBy}'s testimony`}
                  {!isDraft
                    ? ' — view submitted testimony'
                    : closed || !item.canEdit
                      ? ' — view draft'
                      : ' — continue testimony draft'}
                </span>
              </Link>
              {item.year && (
                <Badge variant="secondary" className="h-4 rounded-md px-1 text-xs text-muted-foreground">
                  {item.year}
                </Badge>
              )}
              {item.dead && (
                <Badge variant="destructive" className="h-4 rounded-full px-1.5 text-xs text-white">
                  Failed
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">
                {formatBillStatusName(item.billStatus)}
              </span>
            </div>
            {billLabel && (
              <p className="mt-0.5 line-clamp-2 sm:line-clamp-1 text-sm text-muted-foreground">{billLabel}</p>
            )}
            {!item.mine && <WriterPill name={item.writtenBy} isDraft={isDraft} />}
          </div>
          <PositionBadge position={item.position} />
        </div>

        {entries.length > 1 && (
          <RoundPills entries={entries} selectedId={entry.item.id} onSelect={setSelectedId} />
        )}

        {/* Testimony excerpt */}
        {item.excerpt ? (
          <p className="line-clamp-2 text-sm leading-relaxed text-foreground/80">{item.excerpt}</p>
        ) : (
          <p className="text-sm italic text-muted-foreground">No testimony text yet.</p>
        )}

        {/* State + deadline + action */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {!isDraft && <SubmittedChip submittedAt={item.submittedAt} />}

          {closed && closedNote && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <XCircle className="h-3 w-3" />
              {closedNote}
            </span>
          )}

          {countdown && hearingAt && (
            <HearingCountdown hearingAt={hearingAt} countdown={countdown} urgent={urgent} />
          )}

          {!countdown && nextDeadline && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex cursor-default items-center gap-1 text-xs text-muted-foreground underline decoration-dotted underline-offset-2">
                  <CalendarClock className="h-3 w-3" />
                  Next deadline: {nextDeadline.name} · {formatDate(nextDeadline.date + 'T00:00:00')}
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-64">
                &ldquo;{nextDeadline.name}&rdquo; is the next procedural deadline this bill must
                clear to stay active this session. No hearing is scheduled yet — testimony opens
                once one is.
              </TooltipContent>
            </Tooltip>
          )}

          {isDraft && item.updatedAt && (
            <span className="text-xs text-muted-foreground">
              Edited {formatDate(item.updatedAt)}
            </span>
          )}

          <CardActionLabel
            label={
              !isDraft
                ? 'View testimony'
                : closed
                  ? 'View draft'
                  : !item.mine
                    ? item.canEdit
                      ? 'Open draft'
                      : 'View draft'
                  : urgent
                    ? 'Finish & submit'
                    : 'Continue draft'
            }
            navigating={navigating}
          />
        </div>
      </div>

      {/* Card actions menu — layered above the stretched link */}
      <div className="relative z-10 flex items-start p-2">
        <TestimonyCardMenu
          item={item}
          isDraft={isDraft}
          showRound={entries.length > 1}
          onDeleted={onDeleted}
          tenantId={tenantId}
        />
      </div>
    </div>
  );
}

/**
 * Switches a card between a bill's hearing-round testimonies. Layered above the
 * card's stretched link so a pill click selects instead of navigating.
 */
function RoundPills({
  entries,
  selectedId,
  onSelect,
}: {
  entries: DecoratedTestimony[];
  selectedId: string;
  onSelect: (testimonyId: string) => void;
}) {
  return (
    <div className="relative z-10 flex flex-wrap gap-1.5" role="group" aria-label="Hearing round">
      {entries.map(({ item, isDraft }) => {
        const selected = item.id === selectedId;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(item.id)}
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors',
              selected
                ? 'border-primary/40 bg-primary/10 text-foreground ring-1 ring-primary/30'
                : 'border-border bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            {isDraft ? <PenLine className="h-3 w-3" /> : <Check className="h-3 w-3 text-green-700" />}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function TestimonyCardMenu({
  item,
  isDraft,
  showRound,
  onDeleted,
  tenantId,
}: {
  item: TestimonyListItem;
  isDraft: boolean;
  /** The bill has several testimonies — name the round in messages. */
  showRound: boolean;
  onDeleted: (testimonyId: string) => void;
  /** Active org, for reading a teammate's testimony. */
  tenantId: string | null;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const which = showRound ? `${item.billNumber} (${item.label})` : item.billNumber;
  const [deleting, setDeleting] = useState(false);

  const handleCopy = async () => {
    try {
      const draft = await data.testimony.getById(item.id, item.mine ? null : tenantId);
      const text = tiptapPlainText(draft?.contentJson);
      if (!text) {
        toast({ title: 'Nothing to copy', description: 'This testimony has no text yet.' });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast({ title: 'Copied', description: `Testimony for ${which} copied to clipboard.` });
    } catch {
      toast({ title: 'Copy failed', description: 'Could not copy the testimony text.', variant: 'destructive' });
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await data.testimony.removeById(item.id);
      onDeleted(item.id);
      toast({
        title: isDraft ? 'Draft deleted' : 'Testimony removed',
        description: isDraft
          ? `Your ${which} testimony draft was deleted.`
          : `Your ${which} testimony record was removed.`,
      });
      setConfirmOpen(false);
    } catch {
      toast({ title: 'Delete failed', description: 'Could not delete the testimony. Please try again.', variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground"
            aria-label={`More actions for ${item.billNumber}`}
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <a href={toPublicCapitolUrl(item.billUrl)} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-2 h-4 w-4" />
              Open on Capitol site
              <NewTabHint />
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleCopy}>
            <Copy className="mr-2 h-4 w-4" />
            Copy testimony text
          </DropdownMenuItem>
          {/* Only the author can delete — teammates (admins included) can't. */}
          {item.mine && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-red-600 focus:text-red-600"
                onClick={() => setConfirmOpen(true)}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                {isDraft ? 'Delete draft' : 'Remove testimony record'}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isDraft ? 'Delete this draft?' : 'Remove this testimony record?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isDraft
                ? `Your testimony draft for ${which} will be permanently deleted. This cannot be undone.`
                : `Your ${which} testimony record will be removed from the Hawaiʻi Bill Tracker. This does not withdraw testimony already submitted on the Capitol website, and it cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              className="bg-red-600 hover:bg-red-700"
              disabled={deleting}
            >
              {deleting ? 'Deleting…' : isDraft ? 'Delete draft' : 'Remove record'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * Who wrote a teammate's testimony and where it stands, at a glance:
 * "Kai is drafting" or "Submitted by Kai". The user's own cards carry none.
 */
function WriterPill({ name, isDraft }: { name: string; isDraft: boolean }) {
  return (
    <span
      className={cn(
        'mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium',
        isDraft
          ? 'border-ochre/40 bg-ochre/10 text-ochre'
          : 'border-primary/30 bg-primary/10 text-primary',
      )}
    >
      <UserRound className="h-3 w-3 shrink-0" />
      <span className="truncate">{isDraft ? `${name} is drafting` : `Submitted by ${name}`}</span>
    </span>
  );
}

/**
 * Circular state indicator at the left of each card: green check for
 * submitted, blue pen for drafts — ringed in red with a pulse when the
 * testimony deadline is imminent — and muted for dead bills or drafts
 * whose submission window has closed.
 */
function StateMedallion({
  isDraft,
  urgent,
  dead,
  closed,
}: {
  isDraft: boolean;
  urgent: boolean;
  dead: boolean;
  closed: boolean;
}) {
  if (dead || (isDraft && closed)) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {dead ? <XCircle className="h-4 w-4" /> : <PenLine className="h-4 w-4" />}
      </span>
    );
  }
  if (!isDraft) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700">
        <Check className="h-4 w-4" />
      </span>
    );
  }
  if (urgent) {
    return (
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700 ring-2 ring-red-200">
        <span
          className="absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-40 motion-safe:animate-ping"
          aria-hidden="true"
        />
        <PenLine className="relative h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
      <PenLine className="h-4 w-4" />
    </span>
  );
}

const POSITION_STYLES: Record<TestimonyPosition, { label: string; className: string }> = {
  support: { label: 'Support', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  oppose: { label: 'Oppose', className: 'border-red-200 bg-red-50 text-red-700' },
  support_with_amendments: { label: 'Support w/ amendments', className: 'border-amber-200 bg-amber-50 text-amber-700' },
};

function PositionBadge({ position }: { position: TestimonyPosition }) {
  const { label, className } = POSITION_STYLES[position];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium',
        className,
      )}
    >
      {label}
    </span>
  );
}

function SubmittedChip({ submittedAt }: { submittedAt: string | null }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
      <Check className="h-3 w-3" />
      Submitted{submittedAt ? ` ${formatDate(submittedAt)}` : ''}
    </span>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  cta,
  action,
}: {
  icon: typeof FileText;
  title: string;
  description: string;
  cta?: { href: string; label: string };
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className={cn('flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-16 text-center', RISE_IN)}>
      <Icon className="h-10 w-10 text-muted-foreground/60" />
      <h3 className="text-lg font-medium">{title}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      {cta && (
        <Button asChild variant="outline" size="sm" className="mt-2">
          <Link href={cta.href}>{cta.label}</Link>
        </Button>
      )}
      {action && (
        <Button variant="outline" size="sm" className="mt-2" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex rounded-lg border bg-card shadow-sm">
          <div className="p-4 pr-0">
            <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
          </div>
          <div className="flex-1 space-y-2.5 p-4">
            <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-5/6 animate-pulse rounded bg-muted" />
            <div className="h-5 w-1/2 animate-pulse rounded-full bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatHearing(hearingAt: Date): string {
  return hearingAt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: HAWAII_TIME_ZONE,
  });
}
