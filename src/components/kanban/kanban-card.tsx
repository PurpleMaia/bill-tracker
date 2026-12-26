import React, { useRef, useState } from 'react';
import { cn, formatBillHeadline, parseLocalDate, todayHawaii } from '@/lib/core/utils';
import { canApplyTags, canAssignBills } from '@/lib/auth/permissions';
import { parseCommittees } from '@/lib/bills/dead-bill';
import { isAwaitingHearing } from '@/lib/bills/kanban-columns';
import { committeeFullName, committeePlainName, hasJointReferral, JOINT_REFERRAL_NOTE } from '@/lib/testimony/committees';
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
import { X, UserPlus, Info, Loader2, Mail, PenLine, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useContacts } from '@/hooks/use-contacts';
import { CONTACT_STAGE_ACTIONS, coversCurrentStage, getContactStage } from '@/lib/legislators/contact-stage';
import { contactedByNames, teamTestimonyChip } from '@/lib/bills/team-activity';
import { billActionHref, stripBillParam, withBillParam } from '@/lib/bills/bill-dialog-url';
import { hasLiveCompanion } from '@/lib/bills/companions';
import { CompanionBadge, CompanionInfoPopover } from './companion-chip';
import { billStatusPhrase, billTone, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { cardUpdate, deadlineShort, spellOutCountdown, trackerLabel } from '@/lib/bills/card-facts';
import { hasNewUpdate } from '@/lib/bills/bill-views';
import { NewTag } from '@/components/ui/new-tag';
import { currentDraftHint } from '@/lib/versions/bill-versions';
import { draftSuffix, plainNumber } from '@/lib/bills/companions';
import { formatNames } from '@/lib/bills/team-activity';
import { SessionYearChip } from '@/components/bills/session-year-chip';
import { isPastSessionYear } from '@/lib/bills/session-years';
import { Button } from '@/components/ui/button';
import { AddTagButton, CardTags } from '../tags/card-tag-selector';
import { getNextDeadline, getDeadlineTier, formatDeadlineStanding } from '@/lib/bills/dead-bill';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { HAWAII_TIME_ZONE, getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { getTestimonyEligibility, hasCommitteeRecommendation } from '@/lib/testimony/testimony-eligibility';
import { DeadBillInfoPopover } from './dead-bill-info-popover';
import type { BillStatus as DBBillStatus } from '@/db/types';
import { useBills } from '@/hooks/contexts/bills-context';
import { useAuth } from '@/hooks/contexts/auth-context';
import { CardMenu } from './card-menu';
import { CardTool } from './card-tool';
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

/** The button at a failed card's lower right that explains what happened. */
const EXPLAIN =
  'ml-auto h-7 shrink-0 self-end border px-2.5 text-[13px] font-semibold max-md:h-9 max-md:px-3';
const EXPLAIN_TONE = {
  failed: 'border-lehua/50 text-lehua hover:bg-lehua-100 hover:text-lehua',
  vetoed: 'border-veto/50 text-veto hover:bg-veto-100 hover:text-veto',
};

/**
 * A failed card's "Why?": opens the explanation. Its own component so the
 * one-time pulse hook only runs for failed cards.
 */
function WhyButton({ tone, ...props }: { tone: 'failed' | 'vetoed' } & Omit<React.ComponentProps<typeof DeadBillInfoPopover>, 'children'>) {
  const pulse = useFirstFailedPulse();
  return (
    <DeadBillInfoPopover {...props}>
      <Button
        size="xs"
        variant="outline"
        className={cn(EXPLAIN, EXPLAIN_TONE[tone], pulse && 'motion-safe:animate-why-ring')}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Why did ${props.billNumber} stop?`}
      >
        Why?
      </Button>
    </DeadBillInfoPopover>
  );
}

/** The card's one action: what to do on the left, the time left on the right. */
const CARD_CTA = 'h-9 w-full min-w-0 justify-between gap-2 px-3 text-sm max-md:h-11';

/** What has been done, or can't be: words in the colour of their meaning, no badge. */
/** A contact this close to its deadline gets the filled Salmon button. */
const DUE_SOON_DAYS = 2;
const FACT = 'text-[13px] font-semibold leading-[18px]';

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
    const { acceptLLMChange, rejectLLMChange, testimonyStatuses, teamTestimony, showArchived, seenUpdates } = useBills();
    const { user, activeTenant } = useAuth();
    const committeeNames = useCommitteeNames();
    const router = useRouter();
    const contacts = useContacts();
    const [navigatingTo, setNavigatingTo] = useState<'testimony' | 'contact' | null>(null);
    const vis = cardVisibility(boardMode, { signedIn: !!user });
    // A dead bill whose companion is still alive reads as "moving", not "Failed".
    const movingOn = hasLiveCompanion(bill);
    const showAsFailed = bill.dead && !movingOn;
    // A stopped bill's colour, the same one it has in Find Bills. A vetoed bill's
    // column already carries its colour, so only its words do.
    const stoppedTone = billTone({ status: bill.current_bill_status, dead: bill.dead, companion: bill.companion });
    const tone = bill.dead && (stoppedTone === 'failed' || stoppedTone === 'moving' || stoppedTone === 'vetoed') ? stoppedTone : null;
    const openCompanion = () => {
      if (bill.companion) router.push(withBillParam(window.location.search, bill.companion.id));
    };

    const canSeeTracking = activeTenant?.orgRole === 'admin';
    const trackedBy = bill.tracked_by ?? [];
    const trackedCount = bill.tracked_count ?? trackedBy.length;
    const trackers = vis.showTrackedCount && canSeeTracking ? trackerLabel(trackedBy, trackedCount, user?.id) : null;

    const canAssign = vis.showRemoveAssign && canAssignBills(user, activeTenant?.orgRole);
    // Removing a bill takes it off the board for EVERYONE in the org, so it is
    // restricted to org admins (not merely anyone who can assign bills).
    const canRemoveFromBoard = vis.showRemoveAssign && activeTenant?.orgRole === 'admin';
    // Anyone who can't remove the bill org-wide can still stop tracking it
    // themselves (org workers, and default/no-org users removing their own list).
    const canUntrack = vis.showRemoveAssign && !canRemoveFromBoard && showUnadoptButton && !!onUnadopt;

    const headline = formatBillHeadline(bill);
    const statusPhrase = billStatusPhrase(
      { bill_number: bill.bill_number, status: bill.current_bill_status, dead: bill.dead, companion: bill.companion },
      bill.latest_update?.statustext,
      new Date(),
    );
    // The veto column holds bills already vetoed and bills that only may be, so
    // each card there says which.
    const vetoPhrase =
      !tone && stoppedTone === 'vetoed' ? (bill.final_veto ? 'Vetoed' : 'May be vetoed') : null;
    const committeeReferrals = bill.committee_assignment ? parseCommittees(bill.committee_assignment) : [];
    // Names, not codes, for people who don't know them; the codes are in the tooltip.
    const committeeLine = committeeReferrals.length > 0
      ? committeeReferrals.map((code) => committeePlainName(code, committeeNames)).join(' · ')
      : null;

    // Hover-tooltip content for the committee chip: each referral spelled out,
    // plus a note when any referral is joint. Unknown codes pass through as-is
    // (committeeFullName echoes them), which is fine inside an explanatory
    // tooltip — there's no affordance to leave dangling.
    const committeeIsJoint = bill.committee_assignment
      ? hasJointReferral(bill.committee_assignment)
      : false;
    const committeeTooltip = committeeLine ? (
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

    const now = new Date();
    const update = bill.latest_update
      ? cardUpdate(bill.latest_update, { status: bill.current_bill_status, committeeAssignment: bill.committee_assignment }, now)
      : null;
    // Only on your own board: what you have seen says nothing on someone else's.
    const isNew = boardMode === 'own' && hasNewUpdate(bill.update_count, seenUpdates?.[bill.id]);
    const drafts = bill.drafts || draftSuffix(bill.bill_number);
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
    // Same eligibility rules as the dialog and testimony page (closed in
    // conference and later, and after the final hearing deadline), so the card
    // never says testimony is due when it can't be given.
    const testimonyOpen =
      !recommended &&
      !!testimonyDeadline &&
      !testimonyDeadline.hearingPassed &&
      !!hearingAt &&
      getTestimonyEligibility({
        dead: bill.dead,
        billStatus: bill.current_bill_status as DBBillStatus,
        committeeAssignment: bill.committee_assignment ?? null,
        deadlines: deadlinesForYear(bill.year),
        today,
        hearingPassed: testimonyDeadline.hearingPassed,
        latestStatusText: bill.latest_update?.statustext ?? null,
        billYear: bill.year,
      }).allowed;
    const testimonyDue = !testimonyState && testimonyOpen;
    // Hearing has passed (by date) or the committee has reported the bill out:
    // show a muted "Testimony closed" chip instead.
    const testimonyClosed =
      !testimonyState && (!!testimonyDeadline?.hearingPassed || recommended);
    const countdownLabel = testimonyDeadline?.countdown ? spellOutCountdown(testimonyDeadline.countdown) : null;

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
    const testimonyCta = showActions && testimonyOpen && testimonyState !== 'submitted';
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
    // The filled Salmon button is only for what is due in the next two days (testimony uses the same
    // window: getTestimonyDeadline().urgent). Everything else is white with a Salmon outline.
    const contactSoon = showDeadlineCountdown && deadlineDaysAway !== null && deadlineDaysAway <= DUE_SOON_DAYS;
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
                tone === 'failed' && 'border-lehua/30 bg-lehua-50',
                tone === 'moving' && 'border-ochre/50 bg-ochre-50',
                // News you have not opened: the ring goes when you open it. Drawn
                // inside the edge, since the column would clip it outside.
                isNew && !isHighlighted && 'border-news-bright shadow-[inset_0_0_0_1px_hsl(var(--news-bright))] hover:border-news-bright',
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
            aria-label={`View details for ${bill.bill_number}: ${bill.bill_title}${isNew ? '. New update' : ''}`}
            tabIndex={0}
        >
            <div className="flex flex-col">

            <div className="flex w-full cursor-pointer flex-col">
                {/* Number, year and the card's tools. A stopped bill's is followed
                    by what happened to it. */}
                <div className="px-3 pt-2.5">
                  <div className="flex min-h-6 items-center gap-2">
                    <span className={cn('docket shrink-0 text-[15px]', tone ? TONE_CLASS[tone].text : 'text-ulu')}>
                      {plainNumber(bill.bill_number)}
                      {drafts && <span title={currentDraftHint(drafts)} className="ml-1.5 text-[13px] font-medium opacity-80">{drafts}</span>}
                    </span>
                    {/* A past-session bill is always flagged; a live-session year is
                        only shown when archived bills are mixed into the board. */}
                    {(showArchived || isPastSessionYear(bill.year)) && (
                      <SessionYearChip year={bill.year} />
                    )}
                    {/* Touch screens have no hover, and small icons side by side are
                        easy to mis-tap: one menu instead. */}
                    <CardMenu
                      bill={bill}
                      canTag={!showAsFailed && boardMode !== 'active-boards' && canApplyTags(activeTenant?.orgRole)}
                      canAssign={!showAsFailed && canAssign}
                      canRemove={canRemoveFromBoard}
                      onUntrack={canUntrack ? () => onUnadopt?.(bill.id) : undefined}
                      className="-my-2 -mr-2.5 ml-auto hidden shrink-0 [@media(hover:none)]:block"
                    />
                    {/* Shown on hover on a laptop, but also while a control inside has
                        keyboard focus or its menu is open, and always on a failed card. */}
                    <div
                      className={cn(
                        'ml-auto flex shrink-0 items-center gap-0.5 transition-opacity [@media(hover:none)]:hidden',
                        !showAsFailed &&
                          'opacity-0 focus-within:opacity-100 group-hover:opacity-100 has-[[data-state=open]]:opacity-100',
                      )}
                    >
                      {!showAsFailed && (
                        <AddTagButton billId={bill.id} billTags={bill.tags} readOnly={boardMode === 'active-boards'} />
                      )}
                      {!showAsFailed && canAssign && (
                        <AssignBillDialog
                          bill={bill}
                          trigger={
                            <CardTool
                              tip="Assign to a user"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Assign ${bill.bill_number} to a user`}
                            >
                              <UserPlus />
                            </CardTool>
                          }
                        />
                      )}
                      {canUntrack && (
                        <CardTool
                          tip="Untrack bill"
                          className="hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); onUnadopt?.(bill.id); }}
                          aria-label={`Untrack ${bill.bill_number}`}
                        >
                          <X />
                        </CardTool>
                      )}
                      {canRemoveFromBoard && (
                        <RemoveFromBoardDialog
                          bill={bill}
                          trigger={
                            <CardTool
                              tip="Remove from board"
                              className="hover:text-destructive"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Remove ${bill.bill_number} from the board`}
                            >
                              <X />
                            </CardTool>
                          }
                        />
                      )}
                    </div>
                  </div>

                  {(tone || vetoPhrase) && (
                    <p className={cn('mt-0.5 text-[13px] font-bold leading-[18px]', TONE_CLASS[tone ?? 'vetoed'].text)}>{vetoPhrase ?? statusPhrase}</p>
                  )}
                </div>

                <div className="px-3 pb-3 pt-1">
                {/* Headline — curated nickname or cleaned-up official title */}
                {headline && (
                  <p className={cn('line-clamp-2 font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]', showAsFailed && 'text-ink-muted')} title={headline}>
                    {headline}
                  </p>
                )}

                {/* Description — 2 lines with ellipsis */}
                <p className={cn(
                  'line-clamp-2',
                  headline ? 'mt-0.5 text-sm leading-5 text-muted-foreground' : 'font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em] text-foreground'
                )}>
                  {bill.description}
                </p>

                {/* The news in a few words: the hearing if one is set, or else the last
                    thing that happened. In its own panel, so it doesn't run on from the
                    description. The full date and official text are in the tooltip. */}
                {bill.latest_update && update && (
                  <ChipTooltip
                    content={
                      <>
                        <p className="font-medium">
                          {parseLocalDate(bill.latest_update.date)?.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                        </p>
                        <p>{bill.latest_update.statustext}</p>
                        {isNew && <p className="mt-1 font-medium">New since you last opened this bill</p>}
                      </>
                    }
                  >
                    <div className={cn('mt-2.5 flex items-start justify-between gap-2 rounded-md px-2.5 py-2 text-[13px] leading-[18px]', tone === 'failed' || tone === 'moving' ? 'bg-paper-raised/80' : 'bg-paper-sunk')}>
                      <p className="line-clamp-2">
                        <span className="font-bold">{update.lead}</span>
                        {update.rest && <> {update.rest}</>}
                      </p>
                      {isNew && <NewTag solid />}
                    </div>
                  </ChipTooltip>
                )}

                <CardTags tags={bill.tags} className="mt-2" />

                {/* Committees and what your team has done, as plain words. */}
                <div className={cn('flex items-end gap-2', tone && 'mt-1')}>
                <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 empty:hidden">
                    {committeeLine && (
                      <ChipTooltip content={committeeTooltip}>
                        <span className={cn(FACT, 'line-clamp-2 text-muted-foreground')}>{committeeLine}</span>
                      </ChipTooltip>
                    )}
                    {testimonyState === 'submitted' && (
                      <ChipTooltip content={testifiedTitle}>
                        <span className={cn(FACT, 'text-kalo')}>Testified</span>
                      </ChipTooltip>
                    )}
                    {testimonyState === 'draft' && !testimonyCta && (
                      <ChipTooltip content="You have a testimony draft for this bill">
                        <span className={cn(FACT, 'text-ulu')}>Draft started</span>
                      </ChipTooltip>
                    )}
                    {teamChip && testimonyState !== 'submitted' && (
                      <ChipTooltip content={teamChip.tooltip}>
                        <span className={cn(FACT, teamChip.kind === 'submitted' ? 'text-kalo' : 'text-ulu')}>{teamChip.label}</span>
                      </ChipTooltip>
                    )}
                    {/* The CTA below carries the countdown when it shows. */}
                    {testimonyDue && !testimonyCta && (
                      <ChipTooltip content={testimonyChipTitle}>
                        <span className={cn(FACT, 'text-alaea-800')}>
                          {countdownLabel ? `Testimony ${countdownLabel}` : 'Testimony due'}
                        </span>
                      </ChipTooltip>
                    )}
                    {testimonyClosed && (
                      <ChipTooltip content={testimonyClosedTitle}>
                        <span className={cn(FACT, 'font-medium text-muted-foreground')}>Testimony closed</span>
                      </ChipTooltip>
                    )}
                    {contactCovered && contactStage && (
                      <ChipTooltip
                        content={`${contactedBy ? `Contacted by ${contactedBy}` : 'Your team logged a contact'} for this stage (${CONTACT_STAGE_ACTIONS[contactStage].toLowerCase()})`}
                      >
                        <span className={cn(FACT, 'text-kalo')}>Contacted</span>
                      </ChipTooltip>
                    )}
                    {/* The button below carries the hearing deadline when it shows. A bill
                        with a hearing set has that date to go by instead. */}
                    {nextDeadline && deadlineDaysAway !== null && !contactCta && !hearingAt && (
                      <ChipTooltip content={formatDeadlineStanding(nextDeadline, deadlineDaysAway, showDeadlineCountdown)}>
                        <span
                          className={cn(
                            FACT,
                            deadlineTier === 'urgent' ? 'text-lehua' : deadlineTier === 'warning' ? 'text-alaea-800' : 'text-muted-foreground',
                          )}
                        >
                          {showDeadlineCountdown ? 'Needs a hearing' : 'Deadline'}: {deadlineShort(nextDeadline.date, deadlineDaysAway)}
                        </span>
                      </ChipTooltip>
                    )}
                    {trackers && (
                      <ChipTooltip content={formatNames(trackedBy.map((t) => t.username || t.email || 'Unknown'), 6) || trackers}>
                        <span className={cn(FACT, 'font-medium text-muted-foreground')}>{trackers}</span>
                      </ChipTooltip>
                    )}
                    {!movingOn && (
                      <CompanionBadge
                        bill={bill}
                        linkOutHref={companionHref && bill.companion ? companionHref(bill.companion.id) : undefined}
                        onOpenCompanion={openCompanion}
                      />
                    )}
                </div>
                  {movingOn && bill.companion && (
                    <CompanionInfoPopover
                      billNumber={bill.bill_number}
                      companion={bill.companion}
                      linkOutHref={companionHref ? companionHref(bill.companion.id) : undefined}
                      onOpenCompanion={openCompanion}
                      onShowWhy={() => onCardClick(bill)}
                      onTrack={onTrackCompanion && !companionOnBoard ? () => onTrackCompanion(bill) : undefined}
                    >
                      <CardTool
                        tip="About its companion bill"
                        className="-mb-1 -mr-1 ml-auto h-8 w-8 shrink-0 self-end rounded-full text-alaea-800 hover:bg-ochre-100 hover:text-alaea-800 max-md:h-10 max-md:w-10 [&_svg]:size-5"
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`${statusPhrase}. More info.`}
                      >
                        <Info />
                      </CardTool>
                    </CompanionInfoPopover>
                  )}
                  {showAsFailed && (
                    <WhyButton
                      tone={tone === 'vetoed' ? 'vetoed' : 'failed'}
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
                              Remove from board
                            </Button>
                          }
                        />
                      ) : undefined}
                    />
                  )}
                </div>
                </div>
            </div>

            <div className="contents">
            {/* What this bill needs from you, with the time left. Filled only when it is due soon. */}
            {(testimonyCta || contactCta) && (
              <div className="grid gap-1.5 px-3 pb-3">
                {testimonyCta && (
                  <ChipTooltip content={testimonyChipTitle}>
                    <Button
                      size="xs"
                      variant={testimonyDeadline?.urgent ? 'act' : 'act-outline'}
                      className={CARD_CTA}
                      disabled={navigatingTo !== null}
                      onClick={(e) => goTo(e, 'testimony')}
                      aria-label={`${testimonyState === 'draft' ? 'Finish testimony draft' : 'Write testimony'} for ${bill.bill_number}`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <PenLine aria-hidden="true" />
                        <span className="truncate">{testimonyState === 'draft' ? 'Finish your draft' : 'Write testimony'}</span>
                      </span>
                      {navigatingTo === 'testimony'
                        ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                        : countdownLabel && <span className="shrink-0 font-medium tabular-nums">{countdownLabel}</span>}
                    </Button>
                  </ChipTooltip>
                )}
                {contactCta && contactStage && (
                  <Button
                    size="xs"
                    variant={contactSoon ? 'act' : 'act-outline'}
                    className={CARD_CTA}
                    disabled={navigatingTo !== null}
                    onClick={(e) => goTo(e, 'contact')}
                    title={showDeadlineCountdown && nextDeadline && deadlineDaysAway !== null ? formatDeadlineStanding(nextDeadline, deadlineDaysAway, true) : undefined}
                    aria-label={`${CONTACT_STAGE_ACTIONS[contactStage]} for ${bill.bill_number}`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Mail aria-hidden="true" />
                      <span className="truncate">{CONTACT_STAGE_ACTIONS[contactStage]}</span>
                    </span>
                    {navigatingTo === 'contact'
                      ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      : showDeadlineCountdown && nextDeadline && deadlineDaysAway !== null && (
                        <span className="shrink-0 font-medium tabular-nums">{deadlineShort(nextDeadline.date, deadlineDaysAway)}</span>
                      )}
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
                  Accept
                </Button>
                <Button
                  size="xs" variant="outline" onClick={handleReject} disabled={isProcessing}
                  className="flex-1 bg-destructive/10 border-destructive/30 text-destructive hover:bg-destructive/20"
                >
                  Reject
                </Button>
              </div>
            )}

            {bill.llm_processing && (
              <div className="px-3 pb-3 pt-2 border-t border-border">
                <p className="text-center text-[13px] font-medium text-primary motion-safe:animate-pulse">Checking its status…</p>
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
  if (prev.drafts !== next.drafts) return false;
  if (prev.update_count !== next.update_count) return false;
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
