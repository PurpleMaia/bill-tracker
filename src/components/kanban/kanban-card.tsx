import React, { useRef, useState } from 'react';
import { cn, formatBillHeadline, formatBillStatusName, formatRelativeDate, parseLocalDate, todayHawaii } from '@/lib/core/utils';
import { canAssignBills } from '@/lib/auth/permissions';
import { parseCommittees } from '@/lib/bills/dead-bill';
import { isAwaitingHearing } from '@/lib/bills/kanban-columns';
import { committeeFullName, hasJointReferral, JOINT_REFERRAL_NOTE } from '@/lib/testimony/committees';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

/** Shadcn tooltip wrapper for the card's chips — replaces native title attrs. */
function ChipTooltip({ content, children }: { content: React.ReactNode; children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-[280px] text-xs leading-relaxed">
          {content}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
import { Sparkles, X, Check, Users, PenLine, UserPlus, Hourglass, AlarmClock, History, Loader2, Plus, Landmark, ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useContacts } from '@/hooks/use-contacts';
import { CONTACT_STAGE_ACTIONS, coversCurrentStage, getContactStage } from '@/lib/legislators/contact-stage';
import { contactedByNames, teamTestimonyChip } from '@/lib/bills/team-activity';
import { billActionHref, stripBillParam, withBillParam } from '@/lib/bills/bill-dialog-url';
import { hasLiveCompanion } from '@/lib/bills/companions';
import { CompanionBadge, CompanionChip } from './companion-chip';
import { SessionYearChip } from '@/components/bills/session-year-chip';
import { isPastSessionYear } from '@/lib/bills/session-years';
import { Button } from '@/components/ui/button';
import { CardTagSelector } from '../tags/card-tag-selector';
import { getNextDeadline, getDeadlineTier, formatDeadlineStanding } from '@/lib/bills/dead-bill';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { HAWAII_TIME_ZONE, getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { getTestimonyEligibility, hasCommitteeRecommendation } from '@/lib/testimony/testimony-eligibility';
import { DeadBillInfoPopover } from './dead-bill-info-popover';
import type { BillStatus as DBBillStatus } from '@/db/types';
import { useBills } from '@/hooks/contexts/bills-context';
import { useAuth } from '@/hooks/contexts/auth-context';
import { AssignBillDialog } from './assign-bill-dialog';
import { RemoveFromBoardDialog } from './remove-from-board-dialog';
import { useFirstFailedPulse } from '@/hooks/use-first-failed-pulse';
import type { Bill } from '@/types/legislation';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cardVisibility } from '@/lib/bills/board-display';

/** Grays out a failed card's content; the corner X and "Why?" pill stay sharp. */
const deadDim = 'opacity-50 grayscale-[50%]';

/** The always-visible corner X on a failed card. */
function failedCornerX(ariaLabel: string, title: string, onActivate?: () => void) {
  return (
    <Button
      size="sm"
      variant="outline"
      className="cursor-pointer h-6 w-6 p-0 shrink-0 bg-white border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive"
      onClick={(e) => { e.stopPropagation(); onActivate?.(); }}
      title={title}
      aria-label={ariaLabel}
    >
      <X className="h-3.5 w-3.5" />
    </Button>
  );
}

/**
 * The failed card's "Failed | Why? ›" pill: opens the dead-bill explanation.
 * Its own component so the one-time pulse hook only runs for failed cards.
 */
function FailedWhyPill(props: Omit<React.ComponentProps<typeof DeadBillInfoPopover>, 'children'>) {
  const pulse = useFirstFailedPulse();
  return (
    <DeadBillInfoPopover {...props}>
      <button
        type="button"
        className={cn(
          'inline-flex h-[22px] shrink-0 items-stretch overflow-hidden rounded-sm border-[1.5px] border-destructive font-mono text-[11px] font-semibold uppercase leading-none tracking-[0.04em]',
          pulse && 'motion-safe:animate-why-ring'
        )}
        onClick={(e) => e.stopPropagation()}
        aria-label="Failed. Why did this bill fail?"
      >
        <span className="flex items-center bg-destructive px-1.5 text-destructive-foreground">Failed</span>
        <span className="flex items-center bg-lehua-100 px-1.5 text-destructive">Why? ›</span>
      </button>
    </DeadBillInfoPopover>
  );
}

/**
 * Stamp: the design system's record-style status mark (mono, uppercase,
 * square, bordered). Colour comes from the caller; the word carries meaning.
 */
const STAMP =
  'inline-flex h-5 shrink-0 items-center gap-1 rounded-full border px-2 text-xs font-semibold';

interface KanbanCardProps extends React.HTMLAttributes<HTMLDivElement> {
  bill: Bill;
  isDragging: boolean;
  onCardClick: (bill: Bill) => void;
  onUnadopt?: (billId: string) => void;
  showUnadoptButton?: boolean;
  isHighlighted?: boolean;
  boardMode?: import('@/lib/bills/board-display').BoardMode;
  orgTestimonyState?: 'submitted' | undefined;
  isTracked?: boolean;
  onTrackForSelf?: (bill: Bill) => void | Promise<void>;
  /** Own boards only: track this dead bill's live companion. */
  onTrackCompanion?: (bill: Bill) => Promise<void>;
  /** The companion is already on this board (hides the Track button). */
  companionOnBoard?: boolean;
  /** Embed: the companion chip links out (to this URL) instead of opening in-app. */
  companionHref?: (billId: string) => string;
}

const KanbanCardComponent = React.forwardRef<HTMLDivElement, KanbanCardProps>(
    ({ bill, isDragging, onCardClick, onUnadopt, showUnadoptButton = false, isHighlighted = false, boardMode = 'own', orgTestimonyState, isTracked = false, onTrackForSelf, onTrackCompanion, companionOnBoard = false, companionHref, className, style, ...props }, ref) => {

    // `props` carries @hello-pangea/dnd's dragHandleProps (onClick/onKeyDown/…)
    // when the card is wrapped in a <Draggable>. We pull the two handlers we also
    // want to own out of the spread so we can COMPOSE with them rather than let
    // the spread clobber ours (or vice-versa). See the outer div below.
    const { onClick: dragHandleClick, onKeyDown: dragHandleKeyDown, ...restProps } =
      props as React.HTMLAttributes<HTMLDivElement>;

    // Tap-to-open on touch. @hello-pangea/dnd's touch sensor arms a one-shot
    // click blocker after any touch on the drag handle; the click it lets
    // through arrives with defaultPrevented=true on the FIRST tap, so relying on
    // the composed onClick swallowed that tap and only the second opened the
    // dialog. Instead we detect a genuine tap ourselves from pointer events —
    // pointerdown then pointerup at nearly the same spot, quickly, with no drag
    // — which fires on the first touch and never during a real drag (a drag
    // moves the pointer well past the threshold).
    const tapStart = useRef<{ x: number; y: number; t: number } | null>(null);
    // Set when a touch tap opens the card via onPointerUp, so the synthetic
    // click the browser fires right after doesn't open it a second time.
    const touchTapAt = useRef(0);

    const [isProcessing, setIsProcessing] = useState(false);
    const [isTracking, setIsTracking] = useState(false);
    const [showTrackDialog, setShowTrackDialog] = useState(false);
    const { acceptLLMChange, rejectLLMChange, testimonyStatuses, teamTestimony, showArchived } = useBills();
    const { user, activeTenant } = useAuth();
    const committeeNames = useCommitteeNames();
    const router = useRouter();
    const contacts = useContacts();
    const [navigatingTo, setNavigatingTo] = useState<'testimony' | 'contact' | null>(null);
    const vis = cardVisibility(boardMode, { signedIn: !!user });
    // A dead bill whose companion is still alive reads as "moving", not "Failed".
    const movingOn = hasLiveCompanion(bill);
    const showAsFailed = bill.dead && !movingOn;
    const openCompanion = () => {
      if (bill.companion) router.push(withBillParam(window.location.search, bill.companion.id));
    };

    const canSeeTracking = activeTenant?.orgRole === 'admin';
    const trackedBy = bill.tracked_by ?? [];
    const trackedCount = bill.tracked_count ?? trackedBy.length;

    const canAssign = vis.showRemoveAssign && canAssignBills(user, activeTenant?.orgRole);
    // Removing a bill takes it off the board for EVERYONE in the org, so it is
    // restricted to org admins (not merely anyone who can assign bills).
    const canRemoveFromBoard = vis.showRemoveAssign && activeTenant?.orgRole === 'admin';
    // Anyone who can't remove the bill org-wide can still stop tracking it
    // themselves (org workers, and default/no-org users removing their own list).
    const canUntrack = vis.showRemoveAssign && !canRemoveFromBoard && showUnadoptButton && !!onUnadopt;

    const headline = formatBillHeadline(bill);
    const committeeReferrals = bill.committee_assignment ? parseCommittees(bill.committee_assignment) : [];
    const committeeCodes = committeeReferrals.length > 0 ? committeeReferrals.join(' · ') : null;

    // Hover-tooltip content for the committee chip: each referral spelled out,
    // plus a note when any referral is joint. Unknown codes pass through as-is
    // (committeeFullName echoes them), which is fine inside an explanatory
    // tooltip — there's no affordance to leave dangling.
    const committeeIsJoint = bill.committee_assignment
      ? hasJointReferral(bill.committee_assignment)
      : false;
    const committeeTooltip = committeeCodes ? (
      <div className="space-y-1.5">
        <p className="font-semibold">Referred to</p>
        <ul className="space-y-0.5">
          {committeeReferrals.map((code) => (
            <li key={code}>
              <span className="font-medium">{code}</span> — {committeeFullName(code, committeeNames)}
            </li>
          ))}
        </ul>
        {committeeIsJoint && (
          <p className="border-t border-border/60 pt-1.5 text-muted-foreground">
            {JOINT_REFERRAL_NOTE}
          </p>
        )}
      </div>
    ) : null;

    const today = todayHawaii();
    const nextDeadline = !bill.dead && bill.committee_assignment && bill.current_bill_status
      ? getNextDeadline(
          bill.bill_number,
          bill.current_bill_status as DBBillStatus,
          bill.committee_assignment,
          deadlinesForYear(bill.year),
          today
        )
      : null;

    const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
      onCardClick(bill);
    };

    // True when the event originated on an interactive control nested in the
    // card (buttons, links, the tag selector, dialog triggers). Those stop
    // propagation on click, but pointer events still bubble to the card's
    // onPointerUp — so a touch tap on a button would ALSO open the card without
    // this guard.
    // Note: the card itself has role="button", so we match real nested
    // controls (buttons/links/inputs) rather than [role="button"], which would
    // match the card and block every tap.
    const isInteractiveTarget = (target: EventTarget | null) =>
      target instanceof Element &&
      !!target.closest('button, a, input, textarea, select, [role="menuitem"]');

    const handleAccept = async () => {
      setIsProcessing(true);
      try { await acceptLLMChange(bill.id); } finally { setIsProcessing(false); }
    };

    const handleReject = async () => {
      setIsProcessing(true);
      try { await rejectLLMChange(bill.id); } finally { setIsProcessing(false); }
    };

    const handleTrackForSelf = async () => {
      setIsTracking(true);
      try {
        await onTrackForSelf?.(bill);
        setShowTrackDialog(false);
      } finally {
        setIsTracking(false);
      }
    };

    // Deadline urgency
    const deadlineDaysAway = nextDeadline
      ? Math.ceil((new Date(nextDeadline.date + 'T00:00:00').getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
      : null;

    // Testimony progress: submitted > draft written > due (hearing scheduled) > closed (hearing passed)
    const testimonyState = boardMode === 'active-boards' ? orgTestimonyState : testimonyStatuses[bill.id]; // undefined | 'draft' | 'submitted'
    // One derivation for hearing datetime → countdown / passed, shared with the
    // dialog and testimonies view so the card can't drift from them.
    // Don't pre-gate on isTestimonyUrgent here — getTestimonyDeadline also closes
    // testimony for a bill whose committee already recommended (now a waiting/deferred
    // status) once its hearing has passed, so the card's chip stays in sync with the
    // dialog and testimonies view.
    const testimonyDeadline = !bill.dead
      ? getTestimonyDeadline({
          billStatus: bill.current_bill_status as DBBillStatus,
          latestStatusText: bill.latest_update?.statustext ?? null,
          now: new Date(),
        })
      : null;
    const hearingAt = testimonyDeadline?.hearingAt ?? null;
    // A committee recommendation (PASSED/DEFERRED) in the latest text means the
    // hearing is over even when the notice carries no parseable date — matches the
    // dialog's closed Write action (getTestimonyEligibility).
    const recommended =
      !bill.dead && hasCommitteeRecommendation(bill.latest_update?.statustext ?? '');
    // Still-open hearing: show the "Testimony due" chip when no draft/submission exists yet.
    const testimonyDue =
      !testimonyState && !recommended && !!testimonyDeadline && !testimonyDeadline.hearingPassed && !!hearingAt;
    // Hearing has passed (by date) or the committee has reported the bill out:
    // show a muted "Testimony closed" chip instead.
    const testimonyClosed =
      !testimonyState && (!!testimonyDeadline?.hearingPassed || recommended);
    const countdownLabel = testimonyDeadline?.countdown ?? null;

    // Bottom-right fate countdown while the bill waits for a hearing: if the
    // committee chair doesn't schedule it before the next deadline, it fails.
    // Neutral framing — informative whether the viewer supports or opposes the
    // bill. The Failed badge takes over the corner when the bill dies.
    const showDeadlineCountdown =
      !bill.dead &&
      nextDeadline !== null &&
      deadlineDaysAway !== null &&
      isAwaitingHearing(bill.current_bill_status);
    const deadlineTier = deadlineDaysAway !== null ? getDeadlineTier(deadlineDaysAway) : null;
    const testimonyChipTitle = hearingAt
      ? `Hearing ${hearingAt.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE })} — submit testimony at least 24 hours before the hearing`
      : 'Hearing scheduled — submit testimony at least 24 hours before the hearing';
    // Call-to-action strip. Only on your own board while signed in: the
    // testimony and contact flows need an account, and another org's board is
    // read-only. Hearing still open and nothing submitted → testimony CTA.
    // Somewhere a contact can move the bill and nobody on the team has
    // contacted for this stage yet → contact CTA (same rule as Take Action's
    // "Need to contact"). Hidden until contacts load so it doesn't flash.
    const showActions = !!user && vis.showTestimonyAlert && !bill.dead;
    const testimonyOpen =
      !recommended && !!testimonyDeadline && !testimonyDeadline.hearingPassed && !!hearingAt;
    // Same eligibility rules as the dialog and testimony page (closed in
    // conference and later, and after the final hearing deadline), so the card
    // never offers a flow that's already closed.
    const testimonyCta =
      showActions &&
      testimonyOpen &&
      testimonyState !== 'submitted' &&
      getTestimonyEligibility({
        dead: bill.dead,
        billStatus: bill.current_bill_status as DBBillStatus,
        committeeAssignment: bill.committee_assignment ?? null,
        deadlines: deadlinesForYear(bill.year),
        today,
        hearingPassed: testimonyDeadline?.hearingPassed,
        latestStatusText: bill.latest_update?.statustext ?? null,
      }).allowed;
    const contactStage = showActions
      ? getContactStage({
          status: bill.current_bill_status,
          dead: bill.dead,
          latestStatusText: bill.latest_update?.statustext ?? null,
          finalVeto: bill.final_veto,
        })
      : null;
    const billContacts = contacts.items?.filter((c) => c.billId === bill.id) ?? [];
    const contactCovered =
      !!contactStage && coversCurrentStage(billContacts, contactStage, bill.latest_update?.date);
    const contactCta = !!contactStage && contacts.items !== null && !contactCovered;
    // Who logged the contacts that cover this stage (same rule as the chip).
    const contactedBy =
      contactCovered && contactStage
        ? contactedByNames(
            billContacts.filter((c) => coversCurrentStage([c], contactStage, bill.latest_update?.date)),
          )
        : '';
    // Teammates' testimony (your own board, in an org): who submitted or is drafting.
    const teamChip = vis.showTestimonyAlert ? teamTestimonyChip(teamTestimony[bill.id]) : null;
    const testifiedTitle =
      boardMode === 'active-boards'
        ? 'Someone in this organization submitted testimony for this bill'
        : teamChip?.kind === 'submitted'
          ? `You submitted testimony for this bill. Teammates: ${teamChip.tooltip}`
          : 'You submitted testimony for this bill';
    const goTo = (e: React.MouseEvent, action: 'testimony' | 'contact') => {
      e.stopPropagation();
      if (navigatingTo) return;
      setNavigatingTo(action);
      const here = stripBillParam(window.location.pathname + window.location.search);
      router.push(billActionHref(bill.id, action, here));
    };

    const testimonyClosedTitle = hearingAt
      ? `Hearing was held ${hearingAt.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE })} — the testimony submission window has closed`
      : 'The testimony submission window has closed';

    return (
        <div
            ref={ref}
            className={cn(
                "group relative rounded-xl border bg-card text-card-foreground shadow-[0_1px_2px_hsl(var(--ink)/0.08)] transition-[border-color,box-shadow,transform] duration-100 w-full",
                // Red wash as a gradient layer over the opaque card white — a
                // translucent bg-destructive/5 would replace bg-card and blend
                // with the olive column behind, reading yellow.
                showAsFailed && "[background-image:linear-gradient(hsl(var(--destructive)/0.05),hsl(var(--destructive)/0.05))] border-destructive/20",
                // Dead, but its companion lives on: a yellow wash instead of the red one.
                movingOn && "[background-image:linear-gradient(hsl(var(--ochre-soft)),hsl(var(--ochre-soft)))] border-ochre/40",
                // Keyboard-only focus ring: :focus-visible stays false for mouse
                // clicks, so selecting a card with the mouse draws no border.
                "outline-none focus-visible:ring-2 has-[:focus-visible]:ring-2 ring-ring ring-offset-2",
                "flex flex-col overflow-hidden",
                isDragging
                  // In the air: the system's one shadow and a slight tilt.
                  ? "shadow-lift -rotate-1 border-rule-strong cursor-grabbing"
                  : "hover:border-rule-strong cursor-grab",
                // A pulsing teal halo (not the focus ring, which means
                // keyboard focus): reduced-motion users get a still glow.
                isHighlighted &&
                  "border-primary motion-safe:animate-focus-pulse motion-reduce:shadow-[0_0_0_3px_hsl(var(--primary)/0.35)]",
                className
            )}
            style={style}
            {...restProps}
            // Touch tap-to-open. Record where/when the finger went down so
            // onPointerUp can tell a tap from a drag. Also forward to any
            // pointer handler dnd supplied via the spread.
            onPointerDown={(e) => {
                (restProps.onPointerDown as React.PointerEventHandler<HTMLDivElement> | undefined)?.(e);
                if (e.pointerType === 'touch') {
                    tapStart.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
                }
            }}
            onPointerUp={(e) => {
                (restProps.onPointerUp as React.PointerEventHandler<HTMLDivElement> | undefined)?.(e);
                if (e.pointerType !== 'touch') return;
                // Portaled popover/dialog content bubbles here through React.
                if (!e.currentTarget.contains(e.target as Node)) return;
                const start = tapStart.current;
                tapStart.current = null;
                if (!start) return;
                // Let taps on nested controls do their own thing.
                if (isInteractiveTarget(e.target)) return;
                // A genuine tap: barely moved and lifted quickly. A real drag
                // moves the finger well past this threshold, so it won't open.
                const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
                const elapsed = e.timeStamp - start.t;
                if (moved <= 10 && elapsed <= 500) {
                    touchTapAt.current = e.timeStamp;
                    handleCardClick(e as unknown as React.MouseEvent<HTMLDivElement>);
                }
            }}
            // Mouse/keyboard path. Tap-to-open lives on the SAME element that
            // carries dnd's drag handle. dnd arms a one-shot click guard after a
            // touch, so we skip synthetic touch clicks here (onPointerUp already
            // handled the tap) and let genuine mouse clicks through, composing
            // with the handler dnd supplies via props.
            onClick={(e) => {
                dragHandleClick?.(e);
                if (e.defaultPrevented) return;
                // Skip the synthetic click that follows a touch tap onPointerUp
                // already handled (browsers fire it within ~a few hundred ms).
                if (e.timeStamp - touchTapAt.current < 700) return;
                handleCardClick(e);
            }}
            onKeyDown={(e) => {
                dragHandleKeyDown?.(e);
                if (e.defaultPrevented) return;
                // Let inner buttons (pill, corner X, ...) handle their own keys.
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCardClick(e as unknown as React.MouseEvent<HTMLDivElement>);
                }
            }}
            role="button"
            aria-label={`View details for ${bill.bill_number}: ${bill.bill_title}`}
            tabIndex={0}
        >
            {/* Content layer. On dead bills the content is grayed out piece by
                piece (see deadDim) so the corner X and the "Why?" pill can stay
                sharp; opacity on a parent can't be undone by a child. */}
            <div className="flex flex-col">

            {/* Main content area */}
            <div
                className="flex flex-col w-full cursor-pointer p-3 pb-2"
            >
                {/* Bill number + year + X remove button */}
                <div className="flex items-center gap-1.5">
                  <div className={cn("flex items-center gap-1.5 min-w-0", showAsFailed && deadDim)}>
                    {/* Docket head: the bill number as the record writes it, in a
                        soft ʻulu pill so it reads as a label, not a headline. */}
                    <span className="docket rounded-full bg-ulu-100 px-2 py-[3px] text-ulu">
                      {bill.bill_number}
                    </span>
                    {/* A past-session bill is always flagged; a live-session year is
                        only shown when archived bills are mixed into the board. */}
                    {(showArchived || isPastSessionYear(bill.year)) && (
                      <SessionYearChip year={bill.year} />
                    )}
                  </div>
                  {/* Failed cards: always visible (phones have no hover) and
                      outside the grayed content so it isn't dimmed. */}
                  {showAsFailed && (canRemoveFromBoard || canUntrack) && (
                    <div className="ml-auto flex items-center shrink-0">
                      {canRemoveFromBoard && (
                        <RemoveFromBoardDialog bill={bill} trigger={failedCornerX(`Remove ${bill.bill_number} from the board`, 'Remove from board')} />
                      )}
                      {canUntrack && failedCornerX(`Untrack ${bill.bill_number}`, 'Untrack bill', () => onUnadopt?.(bill.id))}
                    </div>
                  )}
                  {/* Hover-revealed on desktop, but also shown while a button inside has
                      keyboard focus (so focus never lands on an invisible control) and
                      always on touch screens, which have no hover. */}
                  {!showAsFailed && (canAssign || canUntrack || canRemoveFromBoard) && (
                    <div className="ml-auto flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                      {canUntrack && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="cursor-pointer h-6 w-6 p-0 text-muted-foreground hover:bg-secondary hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); onUnadopt?.(bill.id); }}
                          title="Untrack bill"
                          aria-label={`Untrack ${bill.bill_number}`}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      )}
                      {canAssign && (
                        <AssignBillDialog
                          bill={bill}
                          trigger={
                            <Button
                              size="sm"
                              variant="ghost"
                              className="cursor-pointer h-6 w-6 p-0 text-muted-foreground hover:bg-secondary hover:text-primary"
                              onClick={(e) => e.stopPropagation()}
                              title="Assign to user"
                              aria-label={`Assign ${bill.bill_number} to a user`}
                            >
                              <UserPlus className="h-3 w-3" />
                            </Button>
                          }
                        />
                      )}
                      {canRemoveFromBoard && (
                        <RemoveFromBoardDialog
                          bill={bill}
                          trigger={
                            <Button
                              size="sm"
                              variant="ghost"
                              className="cursor-pointer h-6 w-6 p-0 text-muted-foreground hover:bg-secondary hover:text-destructive"
                              onClick={(e) => e.stopPropagation()}
                              title="Remove from board"
                              aria-label={`Remove ${bill.bill_number} from the board`}
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          }
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className={showAsFailed ? cn("flex flex-col", deadDim) : "contents"}>
                {/* Headline — curated nickname or cleaned-up official title */}
                {headline && (
                  <p className="mt-2.5 line-clamp-2 font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]" title={headline}>
                    {headline}
                  </p>
                )}

                {/* Description — 2 lines with ellipsis */}
                <p className={cn(
                  'line-clamp-2 leading-relaxed',
                  headline ? 'mt-1 text-[13px] leading-[18px] text-muted-foreground' : 'mt-2.5 font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em] text-foreground'
                )}>
                  {bill.description}
                </p>

                {/* Latest activity — relative time for scannability; the full
                    date and untruncated text live in the tooltip */}
                {bill.latest_update && (
                  <ChipTooltip
                    content={
                      <>
                        <p className="font-medium">
                          {parseLocalDate(bill.latest_update.date)?.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                        </p>
                        <p>{bill.latest_update.statustext}</p>
                      </>
                    }
                  >
                    <div className="mt-2 flex items-center gap-1 rounded-sm bg-paper-sunk/70 px-2 py-1.5">
                      <History className="h-3 w-3 shrink-0 text-foreground/70" aria-hidden="true" />
                      <span className="shrink-0 text-xs font-medium text-foreground/70">
                        {formatRelativeDate(bill.latest_update.date)}
                      </span>
                      <p className="min-w-0 line-clamp-2 sm:line-clamp-1 text-xs text-muted-foreground">
                        &mdash; {bill.latest_update.statustext}
                      </p>
                    </div>
                  </ChipTooltip>
                )}
                </div>{/* end grayed headline/description/activity */}

                {/* Tags sit below the reading content: the docket head and
                    title lead the card. On another org's board the bill carries
                    that org's tags, shown to everyone but editable by no one. */}
                <div className={cn("mt-2 min-w-0", showAsFailed && deadDim)}>
                  <CardTagSelector billId={bill.id} billTags={bill.tags} readOnly={boardMode === 'active-boards'} />
                </div>

                {/* Status badges footer.
                    Bottom-left: committee identity, superseded by testimony
                    progress chips when there's testimony state.
                    Bottom-right: deadline countdown, superseded by Failed. */}
                <div className="flex items-center flex-wrap gap-1.5 mt-2.5">
                  <div className={showAsFailed ? cn("flex items-center flex-wrap gap-1.5 min-w-0", deadDim) : "contents"}>
                    {/* Committee is the bill's identity, so it always shows;
                        progress stamps sit beside it. Hover/focus tooltip only —
                        a tap falls through to the card. */}
                    {committeeCodes && (
                      <ChipTooltip content={committeeTooltip}>
                        <span className={cn(STAMP, "border-rule bg-paper-raised text-muted-foreground")}>
                          {committeeCodes}
                        </span>
                      </ChipTooltip>
                    )}
                    {testimonyState === 'submitted' && (
                      <ChipTooltip content={testifiedTitle}>
                        <span className={cn(STAMP, "border-transparent bg-kalo-100 text-kalo")}>
                          <Check className="h-2.5 w-2.5" />
                          Testified
                        </span>
                      </ChipTooltip>
                    )}
                    {testimonyState === 'draft' && !testimonyCta && (
                      <ChipTooltip content="You have a testimony draft for this bill">
                        <span className={cn(STAMP, "border-transparent bg-ulu-100 text-ulu")}>
                          <PenLine className="h-2.5 w-2.5" />
                          Draft
                        </span>
                      </ChipTooltip>
                    )}
                    {teamChip && testimonyState !== 'submitted' && (
                      <ChipTooltip content={teamChip.tooltip}>
                        <span
                          className={cn(
                            STAMP,
                            teamChip.kind === 'submitted'
                              ? 'border-primary/30 bg-primary/10 text-primary'
                              : 'border-border bg-secondary text-secondary-foreground',
                          )}
                        >
                          <Users className="h-2.5 w-2.5" />
                          {teamChip.label}
                        </span>
                      </ChipTooltip>
                    )}
                    {/* The CTA below carries the countdown when it shows. */}
                    {testimonyDue && !testimonyCta && (
                      <ChipTooltip content={testimonyChipTitle}>
                        <span className={cn(STAMP, "border-transparent bg-alaea-100 text-alaea-800")}>
                          <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                            <span className="absolute inline-flex h-full w-full rounded-full bg-alaea-800 opacity-75 motion-safe:animate-ping" />
                            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-alaea-800" />
                          </span>
                          <PenLine className="h-2.5 w-2.5" />
                          {countdownLabel ? `Testimony ${countdownLabel}` : 'Testimony due'}
                        </span>
                      </ChipTooltip>
                    )}
                    {testimonyClosed && (
                      <ChipTooltip content={testimonyClosedTitle}>
                        <span className={cn(STAMP, "border-rule bg-paper-raised text-muted-foreground")}>
                          <History className="h-2.5 w-2.5" />
                          Testimony closed
                        </span>
                      </ChipTooltip>
                    )}
                    {contactCovered && contactStage && (
                      <ChipTooltip
                        content={`${contactedBy ? `Contacted by ${contactedBy}` : 'Your team logged a contact'} for this stage (${CONTACT_STAGE_ACTIONS[contactStage].toLowerCase()})`}
                      >
                        <span className={cn(STAMP, "border-transparent bg-kalo-100 text-kalo")}>
                          <Check className="h-2.5 w-2.5" />
                          Contacted
                        </span>
                      </ChipTooltip>
                    )}
                    {/* <Badge variant="outline" className="text-xs h-5 px-2 text-muted-foreground rounded-full">
                      {formatBillStatusName(bill.current_bill_status)}
                    </Badge> */}
                    {vis.showTrackedCount && canSeeTracking && (
                      <div className="flex items-center gap-0.5 text-xs text-muted-foreground">
                        <Users className="h-2.5 w-2.5" />
                        <span>{trackedCount}</span>
                      </div>
                    )}
                  </div>

                  {/* Outside the dimmed group, so it stays readable on a failed card.
                      A movingOn card names its companion in the yellow chip instead. */}
                  {!movingOn && (
                    <CompanionBadge
                      bill={bill}
                      linkOutHref={companionHref && bill.companion ? companionHref(bill.companion.id) : undefined}
                      onOpenCompanion={openCompanion}
                    />
                  )}

                  {/* Bottom-right: tiered deadline countdown for any bill with an
                      upcoming deadline — Failed takes over the corner when the
                      bill dies. Waiting-stage bills get the committee-chair
                      framing in the tooltip; later stages a neutral one. */}
                  <div className="flex items-center gap-2 ml-auto">
                    {movingOn ? (
                      <CompanionChip
                        bill={bill}
                        linkOutHref={companionHref && bill.companion ? companionHref(bill.companion.id) : undefined}
                        onOpenCompanion={openCompanion}
                        onShowWhy={() => onCardClick(bill)}
                        onTrack={onTrackCompanion && !companionOnBoard ? () => onTrackCompanion(bill) : undefined}
                      />
                    ) : showAsFailed ? (
                      <FailedWhyPill
                        companion={bill.companion}
                        onOpenCompanion={openCompanion}
                        companionHref={companionHref && bill.companion ? companionHref(bill.companion.id) : undefined}
                        billNumber={bill.bill_number}
                        year={bill.year}
                        billStatus={bill.current_bill_status}
                        billUrl={bill.bill_url}
                        committeeAssignment={bill.committee_assignment}
                        latestUpdate={bill.latest_update}
                        removeSlot={canRemoveFromBoard ? (
                          <RemoveFromBoardDialog
                            bill={bill}
                            trigger={
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full h-8 text-xs border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={(e) => e.stopPropagation()}
                                aria-label={`Remove ${bill.bill_number} from the board`}
                              >
                                <X className="h-3.5 w-3.5 mr-1.5" />
                                Remove from board
                              </Button>
                            }
                          />
                        ) : undefined}
                      />
                    ) : nextDeadline && deadlineDaysAway !== null && (
                      /* Original concise tooltip, deliberately NOT a glossary
                         term: appending the deadline-jargon definition here
                         turned a glance-able pill into a paragraph. The jargon
                         is explained in the bill breakdown instead. */
                      <ChipTooltip
                        content={formatDeadlineStanding(nextDeadline, deadlineDaysAway, showDeadlineCountdown)}
                      >
                        <span
                          className={cn(
                            STAMP,
                            deadlineTier === 'urgent' && 'border-transparent bg-lehua-100 text-lehua',
                            deadlineTier === 'warning' && 'border-transparent bg-alaea-100 text-alaea-800',
                            deadlineTier === 'safe' && 'border-rule bg-paper-raised text-muted-foreground'
                          )}
                        >
                          {deadlineTier === 'urgent' ? (
                            <AlarmClock className="h-2.5 w-2.5" />
                          ) : (
                            <Hourglass className="h-2.5 w-2.5" />
                          )}
                          {new Date(nextDeadline.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          {' · '}
                          {deadlineDaysAway <= 0 ? 'Today' : `${deadlineDaysAway}d`}
                        </span>
                      </ChipTooltip>
                    )}
                  </div>
                </div>
            </div>

            <div className={showAsFailed ? cn("flex flex-col", deadDim) : "contents"}>
            {/* Call-to-action strip: what this bill needs from you now. */}
            {(testimonyCta || contactCta) && (
              <div className={cn('grid gap-1.5 px-3 pb-3 pt-2 border-t border-border', testimonyCta && contactCta ? 'grid-cols-2' : 'grid-cols-1')}>
                {testimonyCta && (
                  <ChipTooltip content={testimonyChipTitle}>
                    <Button
                      size="xs"
                      className="w-full min-w-0 justify-between gap-1.5"
                      disabled={navigatingTo !== null}
                      onClick={(e) => goTo(e, 'testimony')}
                      aria-label={`${testimonyState === 'draft' ? 'Finish testimony draft' : 'Write testimony'} for ${bill.bill_number}`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {navigatingTo === 'testimony'
                          ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                          : <PenLine className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{testimonyState === 'draft' ? 'Finish draft' : 'Write testimony'}</span>
                      </span>
                      {countdownLabel && (
                        <span className="shrink-0 rounded-sm bg-white/20 px-1 text-[11px] font-semibold tabular-nums">
                          {countdownLabel}
                        </span>
                      )}
                    </Button>
                  </ChipTooltip>
                )}
                {contactCta && contactStage && (
                  <Button
                    size="xs"
                    variant="outline"
                    className="w-full min-w-0 justify-between gap-1.5 border-ochre/40 bg-ochre-soft text-foreground hover:bg-ochre/20 hover:text-foreground"
                    disabled={navigatingTo !== null}
                    onClick={(e) => goTo(e, 'contact')}
                    aria-label={`${CONTACT_STAGE_ACTIONS[contactStage]} for ${bill.bill_number}`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {navigatingTo === 'contact'
                        ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                        : <Landmark className="h-3 w-3 shrink-0 text-ochre" />}
                      <span className="truncate">{CONTACT_STAGE_ACTIONS[contactStage]}</span>
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0" />
                  </Button>
                )}
              </div>
            )}

            {/* LLM Action Buttons */}
            {vis.showLlmActions && bill.llm_suggested && !bill.llm_processing && (
              <div className="px-3 pb-3 flex gap-2 pt-2 border-t border-border">
                <Button
                  size="xs" variant="outline" onClick={handleAccept} disabled={isProcessing}
                  className="flex-1 bg-olive-soft border-olive/60 text-foreground hover:bg-olive/30"
                >
                  <Check className="h-3 w-3 mr-1" /> Accept
                </Button>
                <Button
                  size="xs" variant="outline" onClick={handleReject} disabled={isProcessing}
                  className="flex-1 bg-destructive/10 border-destructive/30 text-destructive hover:bg-destructive/20"
                >
                  <X className="h-3 w-3 mr-1" /> Reject
                </Button>
              </div>
            )}

            {bill.llm_processing && (
              <div className="px-3 pb-3 pt-2 border-t border-border">
                <div className="flex items-center justify-center text-xs text-primary gap-1">
                  <Sparkles className="h-3 w-3 animate-pulse" />
                  <span className="animate-pulse">AI Processing...</span>
                </div>
              </div>
            )}

            {/* No handler = nothing to track into (e.g. previewing your own org). */}
            {vis.showTrackForSelf && onTrackForSelf && (
              <div className="px-3 pb-3 pt-2 border-t border-border">
                {isTracked ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground cursor-default"
                    aria-label={`You already track ${bill.bill_number}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Check className="h-3 w-3" />
                    Tracked
                  </button>
                ) : (
                  <AlertDialog open={showTrackDialog} onOpenChange={setShowTrackDialog}>
                    <AlertDialogTrigger asChild>
                      <button
                        type="button"
                        disabled={isTracking}
                        onClick={(e) => { e.stopPropagation(); setShowTrackDialog(true); }}
                        className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/20 disabled:opacity-60"
                        aria-label={`Track ${bill.bill_number}`}
                      >
                        {isTracking ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Tracking…
                          </>
                        ) : (
                          <>
                            <Plus className="h-3 w-3" />
                            Track this bill
                          </>
                        )}
                      </button>
                    </AlertDialogTrigger>
                    <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Track this bill?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This adds {bill.bill_number} to your organization&apos;s board so your team can track it too.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={isTracking} onClick={(e) => e.stopPropagation()}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleTrackForSelf(); }}
                          disabled={isTracking}
                        >
                          {isTracking ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                              Tracking…
                            </>
                          ) : (
                            'Track bill'
                          )}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            )}
            </div>{/* end grayed trailing sections */}
            </div>{/* end content layer */}
      </div>
    );
});
KanbanCardComponent.displayName = "KanbanCard";

const arePropsEqual = (prevProps: KanbanCardProps, nextProps: KanbanCardProps): boolean => {
  if (prevProps.bill.id !== nextProps.bill.id) return false;
  if (prevProps.isDragging !== nextProps.isDragging) return false;
  if (prevProps.isHighlighted !== nextProps.isHighlighted) return false;
  if (prevProps.showUnadoptButton !== nextProps.showUnadoptButton) return false;
  // Active-boards props: the org testimony Set arrives in a second async call
  // after bills load, flipping orgTestimonyState undefined -> 'submitted' with
  // no other prop change. Without these comparisons the memo would skip the
  // re-render and the "Submitted" chip would never appear. In 'own' mode these
  // props are constant, so the checks are always-equal and harmless.
  if (prevProps.boardMode !== nextProps.boardMode) return false;
  if (prevProps.orgTestimonyState !== nextProps.orgTestimonyState) return false;
  // isTracked flips false -> true after the current user tracks the bill (the
  // tracked-ids Set updates optimistically); without this the "Tracked" state
  // would never appear.
  if (prevProps.isTracked !== nextProps.isTracked) return false;
  if (prevProps.onTrackForSelf !== nextProps.onTrackForSelf) return false;
  // Companion chip inputs: the board's bill set changes when the companion is
  // tracked, flipping companionOnBoard (hides the Track button).
  if (prevProps.companionOnBoard !== nextProps.companionOnBoard) return false;
  if (prevProps.onTrackCompanion !== nextProps.onTrackCompanion) return false;
  if (prevProps.companionHref !== nextProps.companionHref) return false;

  const prev = prevProps.bill;
  const next = nextProps.bill;

  if (prev.bill_number !== next.bill_number) return false;
  if (prev.year !== next.year) return false;
  if (prev.nickname !== next.nickname) return false;
  if (prev.bill_title !== next.bill_title) return false;
  if (prev.description !== next.description) return false;
  if (prev.current_bill_status !== next.current_bill_status) return false;
  if (prev.dead !== next.dead) return false;
  if (
    prev.companion?.id !== next.companion?.id ||
    prev.companion?.status !== next.companion?.status ||
    prev.companion?.dead !== next.companion?.dead ||
    prev.companion?.enacted !== next.companion?.enacted
  ) return false;
  if (prev.committee_assignment !== next.committee_assignment) return false;
  if (prev.llm_suggested !== next.llm_suggested) return false;
  if (prev.llm_processing !== next.llm_processing) return false;
  if (prev.tracked_count !== next.tracked_count) return false;

  const prevTags = prev.tags || [];
  const nextTags = next.tags || [];
  if (prevTags.length !== nextTags.length) return false;
  if (prevTags.some((tag, i) => tag.id !== nextTags[i]?.id)) return false;

  const prevUpdate = prev.latest_update;
  const nextUpdate = next.latest_update;
  if (prevUpdate?.statustext !== nextUpdate?.statustext) return false;
  if (prevUpdate?.date !== nextUpdate?.date) return false;

  const prevTracked = prev.tracked_by || [];
  const nextTracked = next.tracked_by || [];
  if (prevTracked.length !== nextTracked.length) return false;

  return true;
};

export const KanbanCard = React.memo(KanbanCardComponent, arePropsEqual);
