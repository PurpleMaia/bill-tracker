'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTrack } from '@/hooks/use-track';
import { sectionForPath } from '@/lib/analytics/paths';
import { billActionHref, withBillParam, type LinkableBillTab } from '@/lib/bills/bill-dialog-url';
import type { Bill, BillStatus, BillDetails, StatusUpdate } from '@/types/legislation';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn, formatBillHeadline, formatBillStatusName, parseLocalDate, todayHawaii } from '@/lib/core/utils';
import { getStatusChipClasses } from '@/components/search/status-chip-classes';
import { FADE_IN } from '@/lib/core/motion';
import { Clock, ExternalLink, FileText, Files, Landmark, LayoutDashboard, Loader2, MessageSquare, PenLine, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { SessionYearChip } from '@/components/bills/session-year-chip';
import { CompanionBadge, CompanionNote, spacedBillNumber } from './companion-chip';
import { hasLiveCompanion } from '@/lib/bills/companions';
import { stageLabel } from '@/lib/bills/stage-labels';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useMemo, useState } from 'react';
import RefreshStatusesButton from '../scraper/scrape-updates-button';
import { useBills } from '@/hooks/contexts/bills-context';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useTrackedBills } from '@/hooks/use-tracked-bills';
import { RemoveFromBoardDialog } from './remove-from-board-dialog';
import { LoginLink } from '@/components/auth/login-link';
import { COLUMN_TITLES, KANBAN_COLUMNS, getColumnPhaseBg } from '@/lib/bills/kanban-columns';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from '@/hooks/use-toast';
import { data } from '@/lib/data-client';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useIsMobile } from '@/hooks/use-mobile';
import { TagSelector } from '../tags/tag-selector';
import { BillDescription } from './bill-description';
import { BillBriefing } from './bill-briefing';
import { explainDeadBill } from '@/lib/bills/dead-bill-explanation';
import { VersionsReportsTab } from './versions-reports-tab';
import { BillCommentsTab } from './bill-comments-tab';
import { useBillComments } from '@/hooks/use-bill-comments';
import { Term } from '@/components/ui/term';
import { resolveDeadlineTerm, resolveCommitteeTerm } from '@/lib/glossary/resolvers';
import { parseCommitteeCodes } from '@/lib/testimony/committees';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { BillBreakdownButton } from './bill-breakdown';
import { getNextDeadline, isFiscalBill, isEnacted } from '@/lib/bills/dead-bill';
import { getGovernorStage } from '@/lib/legislators/governor-contact';
import { getDraftEligibility, getTestimonyEligibility, isTestimonyUrgent } from '@/lib/testimony/testimony-eligibility';
import { HAWAII_TIME_ZONE, getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import type { BillStatus as DBBillStatus } from '@/db/types';
import type { BoardMode } from '@/lib/bills/board-display';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';

export interface BillDetailsDialogProps {
  billID: string | null;
  isOpen: boolean;
  onClose: () => void;
  boardMode?: BoardMode;
  /** Page the Contact / Testimony pages' Back button returns to (set by UrlBillDetailsDialog). */
  returnTo?: string;
  /**
   * Optional control rendered beside the header CTAs. The search page passes a
   * Track button here — a bill opened from search may not be tracked yet, while
   * one opened from a board always is. Kept as a slot so the dialog stays
   * agnostic about where it was opened from.
   */
  trackSlot?: React.ReactNode;
  /**
   * Whether the bill in `trackSlot` is already tracked. With a trackSlot and
   * not tracked, the dialog is a preview pitched at tracking: a compact
   * briefing plus a line on what tracking gets you. Ignored without trackSlot
   * (a bill opened from a board is tracked).
   */
  isTracked?: boolean;
  /**
   * Set by the user's own board views (kanban, spreadsheet) to show Remove from
   * board / Untrack. Explicit rather than inferred from `trackSlot`, which Search
   * omits when the opened bill isn't in its loaded results.
   */
  allowBoardRemoval?: boolean;
  /** Tab to show when the dialog opens (e.g. `comments` from a notification link). */
  initialTab?: LinkableBillTab;
}

// The civic-action colour (Salmon, the `act` button variant) for the dialog's
// testimony and contact calls to action.
const CTA_CLASS = 'border-alaea bg-alaea font-bold text-paper-raised hover:bg-alaea-700 hover:border-alaea-700 hover:text-paper-raised';

interface DialogTab {
  id: 'overview' | 'versions' | 'comments' | 'updates';
  label: string;
  icon: React.ElementType;
  /** Hidden on desktop — see the note on the `updates` tab below. */
  mobileOnly?: boolean;
}

/**
 * Dialog tabs. `mobileOnly` tabs are filtered out on desktop: Status Updates is
 * a side-by-side panel there, so it needs no tab of its own.
 *
 * Typed as DialogTab[] rather than `as const` so the optional keys are visible
 * on every element — `as const` narrows each entry to its own literal type, and
 * reading `.mobileOnly` off the resulting union does not compile.
 */
const TABS: readonly DialogTab[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'versions', label: 'Versions & Reports', icon: Files },
  { id: 'updates', label: 'Status Updates', icon: Clock, mobileOnly: true },
  // Last, so on mobile it sits after Updates.
  { id: 'comments', label: 'Comments', icon: MessageSquare },
];

export function BillDetailsDialog({ billID, isOpen, onClose, boardMode = 'own', returnTo, trackSlot, isTracked = false, allowBoardRemoval = false, initialTab }: BillDetailsDialogProps) {
  // Opened from Find Bills and not tracked yet: pitch tracking (see isTracked).
  const isPreview = !!trackSlot && !isTracked;
  const { bills, setBills, setTempBills, proposeStatusChange, updateBill, viewMode } = useBills();
  const { user, activeTenant } = useAuth();
  const { untrackBill } = useTrackedBills();
  const isMobile = useIsMobile();
  const router = useRouter();
  const pathname = usePathname();
  const track = useTrack();
  // Before any early return: hooks must run in the same order every render.
  const committeeNames = useCommitteeNames();
  // Hosts may pass billID null the moment the dialog closes; keep showing the
  // last bill until the close animation (200ms) has played — see the reset
  // effect below — then drop it so a closed dialog renders nothing.
  const [shownId, setShownId] = useState<string | null>(billID);
  if (billID !== null && billID !== shownId) setShownId(billID);

  // Set while leaving for Contact / Testimony: the dialog stays up until the
  // next page renders, so show progress and ignore dismissals meanwhile
  // (closing would pop the history entry the user is about to come back to).
  const [navigatingTo, setNavigatingTo] = useState<'testimony' | 'contact' | null>(null);
  const [isUntracking, setIsUntracking] = useState(false);
  useEffect(() => {
    if (!navigatingTo) return;
    // Browser back/forward mid-navigation abandons it.
    const reset = () => setNavigatingTo(null);
    window.addEventListener('popstate', reset);
    return () => window.removeEventListener('popstate', reset);
  }, [navigatingTo]);
  const handleOpenChange = () => {
    if (!navigatingTo) onClose();
  };
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [, setSaving] = useState<boolean>(false);
  const [billDetails, setBillDetails] = useState<BillDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  // 'updates' is a MOBILE-ONLY tab. On desktop Status Updates is a side-by-side
  // panel, so promoting it to a tab there would hide it behind a click; on mobile
  // the panels stack and it was stranded below a long Overview scroll.
  const [activeTab, setActiveTab] = useState<DialogTab['id']>('overview');
  // Loaded here, not in the Comments tab: inactive tabs unmount, and the tab
  // pill shows the count before the tab is opened.
  const billComments = useBillComments(shownId, isTracked);

  // The board keeps only tracked/food-related bills in context, but this dialog
  // is also opened from /search over the FULL corpus, where the clicked bill is
  // usually absent from context. Fall back to the fetched billDetails (which
  // extends Bill) so a search result still renders instead of returning null.
  const contextBill = useMemo(() => bills.find(b => b.id === shownId), [bills, shownId]);
  const bill = contextBill ?? billDetails;
  const openCompanion = () => {
    const id = bill?.companion?.id;
    if (id) router.push(withBillParam(window.location.search, id));
  };

  useEffect(() => {
    if (isOpen && billID) {
      // Reopened on a different bill before the close reset ran: don't show the old one's details.
      setBillDetails((prev) => (prev?.id === billID ? prev : null));
      setLoadingDetails(true);
      setDetailsError(null);
      track('bill_opened', { billId: billID, section: sectionForPath(pathname) });
      data.bills.getBillDetails({ billId: billID })
        .then((details) => {
          if (details.updates) {
            details.updates = [...details.updates].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          }
          setBillDetails(details);
          setSelectedStatus(details.current_bill_status || '');
        })
        .catch(() => {
          setDetailsError('Failed to load bill details');
          toast({ title: 'Error', description: 'Failed to load bill details.', variant: 'destructive' });
        })
        .finally(() => setLoadingDetails(false));
    }
  // track/pathname are read at open time only; re-running on them would re-log.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, billID]);

  useEffect(() => {
    if (isOpen) return;
    setNavigatingTo(null);
    // Clear what the dialog displays only after the close animation, so a
    // closing dialog keeps its content (fetched details are the only source
    // for search results that aren't in the bills context).
    const timer = setTimeout(() => {
      setShownId(null);
      setSelectedStatus('');
      setBillDetails(null);
      setDetailsError(null);
      setActiveTab('overview');
    }, 300);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // A link asked for a specific tab: switch to it when that bill opens.
  useEffect(() => {
    if (isOpen && initialTab) setActiveTab(initialTab);
  }, [isOpen, billID, initialTab]);

  // 'updates' only exists on mobile. Crossing to desktop while it is selected
  // would leave every TabsContent inactive and the body blank, so fall back to
  // Overview — where Status Updates is visible as the right-hand panel anyway.
  useEffect(() => {
    if (!isMobile && activeTab === 'updates') setActiveTab('overview');
  }, [isMobile, activeTab]);

  // Nothing to render yet: no context bill and details haven't arrived. While
  // the fetch is in flight show a minimal loading shell (a search result not in
  // context would otherwise flash nothing); once it resolves `bill` is set from
  // billDetails and the full dialog renders below.
  const goTo = (action: 'testimony' | 'contact') => {
    if (!bill || navigatingTo) return;
    setNavigatingTo(action);
    router.push(billActionHref(bill.id, action, returnTo));
  };

  if (!bill) {
    if (!isOpen) return null;
    return (
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-[100vw] sm:max-w-2xl h-[100dvh] sm:h-auto flex flex-col items-center justify-center gap-3 p-8">
          {detailsError ? (
            <p className="text-sm text-destructive">Failed to load bill details.</p>
          ) : (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Loading bill details…</p>
            </>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  // Panels expect a fully-loaded BillDetails. Once getBillDetails resolves it's
  // authoritative (its mapper always sets versions/reports to arrays), so use it
  // directly. Before it loads, fall back to the list `bill` with empty
  // versions/reports so the pre-load render never hits "versions is not
  // iterable". We do NOT merge the two — merging would let the mapper's
  // intentional `undefined` fields clobber real values on the list bill.
  const billForPanels: BillDetails = billDetails ?? {
    ...(bill as BillDetails),
    versions: [],
    reports: [],
  };

  const committeeCodes = parseCommitteeCodes(billForPanels.committee_assignment ?? null);

  const currentStatus = billDetails?.current_bill_status || bill.current_bill_status;
  const isInternInAllBillsView = user?.role === 'user' && viewMode === 'all-bills';
  const canEditBill = !isInternInAllBillsView;
  const canSeeTracking = boardMode !== 'active-boards' && activeTenant?.orgRole === 'admin';
  // Only org admins may change a bill's org status; workers and public users don't see the control.
  const canChangeStatus = activeTenant?.orgRole === 'admin';
  // Remove/Untrack only on the user's own board: not Search, Calendar, Active Boards, or signed out.
  const onOwnBoard = allowBoardRemoval && boardMode !== 'active-boards' && !!user;
  const canRemoveFromBoard = onOwnBoard && activeTenant?.orgRole === 'admin';
  // Mirrors protected-kanban-board's shouldShowUnadoptButton for non-admins.
  const canUntrack = onOwnBoard && !canRemoveFromBoard && viewMode === 'my-bills';
  const removeActionClass = 'border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive';
  const handleUntrack = async () => {
    setIsUntracking(true);
    try {
      if (await untrackBill(bill.id)) onClose();
    } finally {
      setIsUntracking(false);
    }
  };
  /**
   * Remove from board / Untrack. Desktop: an outlined button beside the CTAs.
   * Mobile: a quiet text button at the end of the briefing's What to do.
   */
  const renderRemoveAction = (mobile = false) => {
    const variant = mobile ? 'ghost' : 'outline';
    const cls = mobile
      ? 'h-8 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive'
      : removeActionClass;
    if (canRemoveFromBoard) {
      return (
        <RemoveFromBoardDialog
          bill={bill}
          onRemoved={onClose}
          trigger={
            <Button size="sm" variant={variant} className={cls}>
              <X className="mr-1.5 h-3.5 w-3.5 shrink-0" />
              Remove from board
            </Button>
          }
        />
      );
    }
    if (canUntrack) {
      return (
        <Button size="sm" variant={variant} className={cls} disabled={isUntracking} onClick={handleUntrack}>
          <X className="mr-1.5 h-3.5 w-3.5 shrink-0" />
          Untrack
        </Button>
      );
    }
    return null;
  };

  // Derive the failure explanation and next deadline
  const committeeAssign = billDetails?.committee_assignment || bill.committee_assignment;
  const today = todayHawaii();

  const deadExplanation = (bill.dead && billDetails)
    ? explainDeadBill(
        {
          billNumber: billDetails.bill_number || bill.bill_number,
          billStatus: billDetails.current_bill_status || bill.current_bill_status,
          committeeAssignment: committeeAssign ?? null,
        },
        (billDetails.updates || []).map(u => ({ statustext: u.statustext, date: u.date, chamber: u.chamber })),
        deadlinesForYear(bill.year),
        today,
      )
    : null;

  const nextDeadline = (!bill.dead && committeeAssign)
    ? getNextDeadline(
        bill.bill_number,
        (billDetails?.current_bill_status || bill.current_bill_status) as DBBillStatus,
        committeeAssign,
        deadlinesForYear(bill.year),
        today
      )
    : null;

  const fiscal = committeeAssign ? isFiscalBill(committeeAssign) : false;

  const latestUpdateText =
    billDetails?.updates?.[0]?.statustext ?? bill.latest_update?.statustext ?? null;
  // Derive the hearing window first (shared with the card / testimonies view) so
  // eligibility can close testimony once THIS hearing has passed, not only at the
  // session's final deadline — otherwise the card's "Testimony closed" chip and
  // the dialog's Write action disagree.
  const testimonyDeadline = getTestimonyDeadline({
    billStatus: currentStatus as DBBillStatus,
    latestStatusText: latestUpdateText,
    now: new Date(),
  });

  const eligibilityInput = {
    dead: bill.dead,
    billStatus: currentStatus as DBBillStatus,
    committeeAssignment: committeeAssign ?? null,
    deadlines: deadlinesForYear(bill.year),
    today,
    hearingPassed: testimonyDeadline.hearingPassed,
    latestStatusText: latestUpdateText,
    billYear: bill.year,
  };
  const testimonyEligibility = getTestimonyEligibility(eligibilityInput);
  // Writing is allowed a little earlier than public testimony opens: a bill
  // waiting on its next committee can be drafted for before the hearing notice.
  const draftEligibility = getDraftEligibility(eligibilityInput);
  const testimonyUrgent =
    testimonyEligibility.allowed && isTestimonyUrgent(currentStatus as DBBillStatus);
  const hearingAt = testimonyDeadline.hearingAt;
  const testimonyCountdown = testimonyEligibility.allowed ? testimonyDeadline.countdown : null;
  const urgentTooltip = hearingAt
    ? `Hearing ${hearingAt.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE })}. Submit testimony at least 24 hours before the hearing.`
    : 'Hearing scheduled! Submit testimony at least 24 hours before the hearing.';

  // Once a bill is signed into law, legislators can no longer act on it — the
  // same enacted check that closes testimony also closes Contact Legislator.
  // A failed bill has no one left to ask at any stage either (the briefing
  // drops every contact step for the same reason).
  const enacted = isEnacted(currentStatus as DBBillStatus);
  const governorStage = getGovernorStage(currentStatus, billDetails?.updates);
  const contactDisabled = enacted || bill.dead;
  const contactDisabledReason = enacted
    ? 'This bill has become law! Legislators can no longer act on it.'
    : 'This bill is no longer moving, so there is no one left to contact about it.';
  // Before a final veto the contact page addresses the Governor's office; after
  // one it's back to legislators (an override).
  const contactLabel =
    governorStage === 'awaitingGovernor' || governorStage === 'intentToVeto' ? 'Contact Governor' : 'Contact Legislator';

  const handleSave = async () => {
    try {
      setSaving(true);
      if (isInternInAllBillsView) {
        toast({ title: "Cannot Edit", description: "Switch to 'My Bills' to edit.", variant: "destructive" });
        return;
      }
      if (user?.role === 'user') {
        await proposeStatusChange(bill, selectedStatus as BillStatus, { userId: user.id, role: 'intern' });
        toast({ title: "Change Proposed", description: "Awaiting supervisor approval." });
        onClose();
        return;
      }
      await data.bills.updateStatus({ billId: bill.id, newStatus: selectedStatus, tenantId: activeTenant?.tenantId });
      setBills(prev => prev.map(b => b.id === bill.id
        ? { ...b, llm_suggested: false, llm_processing: false, previous_status: b.current_bill_status, current_bill_status: selectedStatus }
        : b
      ));
      setTempBills(prev => prev.filter(tb => tb.id !== bill.id));
      toast({ title: "Status Updated", description: `Moved to ${COLUMN_TITLES[selectedStatus]}.` });
      onClose();
    } catch {
      toast({ title: "Error", description: "Failed to update status.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdateRefresh = (description: string, committee_assignment: string, introducers: string, updates: StatusUpdate[]) => {
    const sorted = [...updates].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    setBillDetails(prev => prev ? { ...prev, description, committee_assignment, introducers, updates: sorted } : null);
    if (bill) updateBill(bill.id, { description, latest_update: updates[0] ?? null });
  };

  // Mobile has no bottom action bar: Testimony and Contact live in the
  // briefing's What to do list (see BillBriefing `actionButtons`). Signed out,
  // they become login links to the flow they name. A closed action is left out.
  const actionBtnClass = cn('h-8 flex-none px-3', CTA_CLASS);
  const mobileActionButtons = isMobile
    ? {
        testimony: !user ? (
          <Button asChild size="sm" variant="outline" className={actionBtnClass}>
            <LoginLink next={`/bills/${bill.id}/testimony`}>Log in</LoginLink>
          </Button>
        ) : draftEligibility.allowed ? (
          <Button size="sm" variant="outline" className={actionBtnClass} disabled={navigatingTo !== null} onClick={() => goTo('testimony')}>
            {navigatingTo === 'testimony'
              ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              : <PenLine className="mr-1.5 h-3.5 w-3.5" />}
            Testimony
          </Button>
        ) : undefined,
        contact: contactDisabled ? undefined : !user ? (
          <Button asChild size="sm" variant="outline" className={actionBtnClass}>
            <LoginLink next={`/bills/${bill.id}/contact`}>Log in</LoginLink>
          </Button>
        ) : (
          <Button size="sm" variant="outline" className={actionBtnClass} disabled={navigatingTo !== null} onClick={() => goTo('contact')}>
            {navigatingTo === 'contact'
              ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              : <Landmark className="mr-1.5 h-3.5 w-3.5" />}
            Contact
          </Button>
        ),
      }
    : undefined;

  // Source link for the mobile header's icon button (desktop shows it inline).
  const capitolUrl = billDetails?.bill_url ? toPublicCapitolUrl(billDetails.bill_url) : null;

  const breakdownButton = (
    <BillBreakdownButton
      bill={billForPanels}
      currentStatus={currentStatus}
      deadlineName={nextDeadline?.name ?? null}
    />
  );

  // Current status, session year, Failed, Fiscal and companion. Beside the bill number on
  // desktop; on their own row under the title on mobile. A fragment, so each
  // badge stays a direct flex child.
  const showFailed = bill.dead && !hasLiveCompanion(bill);
  const billBadges = (
    <>
      {/* Current status, colored by phase like the Find Bills cards (and the
          board column it sits in). A failed bill shows Failed instead. */}
      {!showFailed && currentStatus && (
        <span
          className={cn(
            'inline-flex h-5 shrink-0 items-center rounded-full border px-2 text-xs font-semibold',
            getStatusChipClasses(currentStatus),
            // White pill on the phase-tinted header, like the card bands.
            'border-transparent bg-card',
          )}
        >
          {formatBillStatusName(currentStatus)}
        </span>
      )}
      <SessionYearChip year={bill.year} />
      {/* Dead but its companion lives on: no "Failed" badge; the briefing's
          yellow box explains the companion instead. */}
      {showFailed && (
        <span className="inline-flex h-5 items-center rounded-full bg-card px-2 text-xs font-semibold text-lehua">Failed</span>
      )}
      {/* Badge is a DIRECT flex child, with the term trigger inside it —
          wrapping the badge in the trigger introduced an inline,
          baseline-aligned button that broke items-center. */}
      {fiscal && (
        // Green, not the secondary gray the past-session year badge uses.
        <Badge className="h-5 text-xs border-transparent bg-kalo-100 text-kalo hover:bg-kalo-100/80">
          <Term slug="fiscal" variant="chip" billId={bill.id} className="leading-none">
            Fiscal
          </Term>
        </Badge>
      )}
      {/* Keyed so an open popover closes when its link switches to the companion. */}
      <CompanionBadge
        key={bill.id}
        bill={bill}
        onOpenCompanion={openCompanion}
        className="border-ochre bg-ochre text-white hover:bg-ochre/90"
      />
    </>
  );

  // Counts on the tab pills; 0 or unknown shows no pill.
  const tabCounts: Partial<Record<DialogTab['id'], number>> = {
    versions: billDetails?.versions?.length,
    updates: billDetails?.updates?.length,
    comments: user ? billComments.comments.length : undefined,
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[100vw] sm:max-w-7xl h-[100dvh] sm:h-[95vh] flex flex-col overflow-hidden p-0 md:p-0 pb-[env(safe-area-inset-bottom)] sm:pb-0 gap-0 rounded-none sm:rounded-lg [&>button]:p-2 [&>button]:rounded-md sm:[&>button]:p-0 sm:[&>button]:rounded-sm">
        {/* Header — compact, with progress.
            text-left overrides DialogHeader's `text-center sm:text-left` default,
            which centered the "RELATING TO ..." title on mobile while the bill
            number beside it read as left-aligned (it sits in a flex row). */}
        {/* Tinted like the bill's cards and board column (the phase tint; red
            when it failed), with the number, year and status as white pills. */}
        <DialogHeader
          className={cn(
            'px-4 sm:px-6 pt-4 sm:pt-5 pb-3 sm:pb-4 border-b border-ink/10 shrink-0 text-left',
            showFailed ? 'bg-lehua-100' : getColumnPhaseBg(currentStatus ?? ''),
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              {/* leading-none on the title so its line box matches the h-5
                  badges beside it — text-lg's default line-height made them sit
                  visually low against it. */}
              <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                <DialogTitle data-bill-tour="number" className="docket rounded-full bg-card px-2.5 py-1 text-sm leading-none text-primary">
                  {bill.bill_number}
                </DialogTitle>
                {/* Desktop: badges beside the number. Mobile moves them to the
                    title line below, leaving this row to the number alone. */}
                {!isMobile && billBadges}
                {/* One entry point for all conceptual explanation, so the
                    surrounding labels can stay unmarked and legible. Mobile
                    shows it on the title line instead, right-anchored. */}
                {!isMobile && breakdownButton}
              </div>
              {/* w-fit so the spotlight tour's highlight hugs the title text
                  instead of the full header width; max-w-full keeps a long
                  title wrapping/clamping as before. */}
              {/* Headline as on the cards, in Purple Franklin: the curated
                  nickname when there is one, with the official subject under
                  it; otherwise the subject itself is the headline. */}
              {bill.nickname?.trim() && (
                <p className="font-display text-xl font-bold leading-tight tracking-[-0.015em] text-uala line-clamp-2 sm:text-2xl sm:line-clamp-1">
                  {bill.nickname.trim()}
                </p>
              )}
              <DialogDescription
                data-bill-tour="title"
                className={cn(
                  'w-fit max-w-full line-clamp-2 sm:line-clamp-1',
                  bill.nickname?.trim()
                    ? 'mt-0.5 text-xs font-semibold uppercase tracking-wide text-ink-muted'
                    : 'font-display text-xl font-bold leading-tight tracking-[-0.015em] text-uala sm:text-2xl',
                )}
              >
                {/* Just the subject: "RELATING TO GOVERNMENT." reads "Government".
                    Official title only — not the nickname, which may differ. */}
                {formatBillHeadline({ bill_title: bill.bill_title }) ?? bill.bill_title}
              </DialogDescription>
            </div>
            {/* Mobile: Track (from Find Bills) and the source link as an icon
                button, in line with the bill number. mr-9 keeps clear of the
                dialog's absolute close button. Desktop shows the link in full. */}
            {(trackSlot || capitolUrl) && (
              <div className="mr-9 flex shrink-0 items-center gap-1 sm:hidden">
                {trackSlot}
                {capitolUrl && (
                  <Button asChild variant="ghost" size="icon" className="h-8 w-8 text-primary">
                    <a
                      href={capitolUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="View on Hawaii State Legislature (opens in a new tab)"
                      title="View on Hawaii State Legislature"
                    >
                      <ExternalLink className="h-5 w-5" />
                    </a>
                  </Button>
                )}
              </div>
            )}
            {/* Source link — in line with the title, desktop only */}
            {billDetails?.bill_url && (
              <a
                href={toPublicCapitolUrl(billDetails.bill_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex align-middle pt-4 text-sm shrink-0 items-center gap-1.5 text-primary hover:text-primary/80 hover:underline whitespace-nowrap"
              >
                <ExternalLink className="h-4 w-4" />
                View on Hawaii State Legislature
                <NewTabHint />
              </a>
            )}
          </div>

          {/* Mobile: the badges get their own row under the title, full header
              width, with How to read anchored to the right edge (ml-auto). */}
          {isMobile && (
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
              {billBadges}
              <span className="ml-auto inline-flex">{breakdownButton}</span>
            </div>
          )}

          {/* Tab row — sub-nav styling (light-gray pill, dark-teal active),
              matching the main header's sub-nav; source link on the right */}
          <div className="mt-3 flex items-center justify-between gap-3">
            {/* Mobile: icon-only tabs share the full width equally, so each is a
                comfortable tap target (~80px at 375px). Desktop: labelled tabs
                sized to content; the row scrolls horizontally rather than
                clipping the last tab if it ever runs out of room. min-w-0 lets
                it actually shrink inside the flex parent. */}
            <nav
              aria-label="Bill views"
              className="flex h-11 w-full min-w-0 max-w-full items-stretch gap-1 overflow-x-auto rounded-md bg-secondary p-1 shadow-sm sm:inline-flex sm:h-10 sm:w-auto sm:gap-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {TABS.filter((t) => !t.mobileOnly || isMobile).map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                const count = tabCounts[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    aria-current={active ? 'page' : undefined}
                    aria-label={isMobile ? `${label}${count ? ` (${count})` : ''}` : undefined}
                    title={isMobile ? label : undefined}
                    className={cn(
                      'inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-sm px-3 text-sm font-medium transition-all sm:flex-none sm:shrink-0 sm:py-1.5',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background',
                      active
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-secondary-foreground hover:bg-white/50',
                    )}
                  >
                    <Icon className="h-5 w-5 sm:mr-2 sm:h-4 sm:w-4" />
                    {/* Mobile is icon-only (plus count): four labelled tabs
                        don't fit at 375px. The aria-label names each tab. */}
                    <span className="hidden sm:inline">{label}</span>
                    {/* Count pill. On mobile the Updates panel heading hides its
                        own count, so the number shows once per screen. */}
                    {count ? (
                      <span
                        className={cn(
                          'ml-1.5 min-w-[1.25rem] rounded-full px-1.5 text-center text-[11px] font-semibold leading-5 tabular-nums',
                          active ? 'bg-white/20 text-white' : 'bg-foreground/10 text-secondary-foreground',
                        )}
                      >
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
            {/* Write Testimony + Contact Legislator CTAs — in line with the tabs,
                desktop only. On mobile they live in the sticky bottom action bar.
                Contact Legislator is always enabled, so it sits in this shared
                wrapper alongside whichever Write Testimony variant renders. */}
            <div data-bill-tour="actions" className="hidden sm:flex shrink-0 items-center gap-2">
              {trackSlot}
              {renderRemoveAction()}
              {!user ? (
                /* Logged-out (the dialog is reachable from public search): both
                   CTAs lead to authenticated flows, so they become login prompts
                   rather than dead buttons, landing on the flow they named. */
                <>
                  <Button asChild size="sm" variant="outline" className={CTA_CLASS}>
                    <LoginLink next={`/bills/${bill.id}/testimony`}>
                      <PenLine className="mr-1.5 h-3.5 w-3.5" />
                      Login to write a testimony
                    </LoginLink>
                  </Button>
                  {!contactDisabled && (
                    <Button asChild size="sm" variant="outline" className={CTA_CLASS}>
                      <LoginLink next={`/bills/${bill.id}/contact`}>
                        <Landmark className="mr-1.5 h-3.5 w-3.5" />
                        Login to contact a legislator
                      </LoginLink>
                    </Button>
                  )}
                </>
              ) : draftEligibility.allowed ? (
                <>
                  {testimonyUrgent && testimonyCountdown && (
                    <span className="text-xs font-semibold text-lehua whitespace-nowrap">
                      Testimony {testimonyCountdown}
                    </span>
                  )}
                  <TooltipProvider delayDuration={100}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="sm"
                          variant="outline"
                          className={cn('relative', CTA_CLASS)}
                          disabled={navigatingTo !== null}
                          onClick={() => goTo('testimony')}
                        >
                          {testimonyUrgent && (
                            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5" aria-hidden="true">
                              <span className="absolute inline-flex h-full w-full rounded-full bg-lehua opacity-75 motion-safe:animate-ping" />
                              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-lehua" />
                            </span>
                          )}
                          {navigatingTo === 'testimony' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <PenLine className="mr-1.5 h-3.5 w-3.5" />}
                          Write Testimony
                        </Button>
                      </TooltipTrigger>
                      {testimonyUrgent ? (
                        <TooltipContent>
                          <p>{urgentTooltip}</p>
                        </TooltipContent>
                      ) : !testimonyEligibility.allowed ? (
                        <TooltipContent>
                          <p>Not open to the public yet — you can start a draft now.</p>
                        </TooltipContent>
                      ) : null}
                    </Tooltip>
                  </TooltipProvider>
                </>
              ) : (
                <TooltipProvider delayDuration={100}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-block shrink-0 cursor-not-allowed">
                        <Button size="sm" variant="outline" disabled className={cn("pointer-events-none", CTA_CLASS)}>
                          <PenLine className="mr-1.5 h-3.5 w-3.5" />
                          Write Testimony
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Testimony closed! {draftEligibility.reason}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {user && (contactDisabled ? (
                <TooltipProvider delayDuration={100}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-block shrink-0 cursor-not-allowed">
                        <Button size="sm" variant="outline" disabled className={cn("pointer-events-none", CTA_CLASS)}>
                          <Landmark className="mr-1.5 h-3.5 w-3.5" />
                          {contactLabel}
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{contactDisabledReason}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className={CTA_CLASS}
                  disabled={navigatingTo !== null}
                  onClick={() => goTo('contact')}
                >
                  {navigatingTo === 'contact' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Landmark className="mr-1.5 h-3.5 w-3.5" />}
                  {contactLabel}
                </Button>
              ))}
            </div>
          </div>
        </DialogHeader>

        {/* Body — split layout */}
        {loadingDetails ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Loading bill details...</p>
            </div>
          </div>
        ) : detailsError ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <p className="text-sm text-destructive">{detailsError}</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => {
                if (shownId) {
                  setLoadingDetails(true); setDetailsError(null);
                  data.bills.getBillDetails({ billId: shownId }).then(setBillDetails).catch(() => setDetailsError('Failed to load')).finally(() => setLoadingDetails(false));
                }
              }}>Try Again</Button>
            </div>
          </div>
        ) : (
          (() => {
            const leftPanel = (
            <div className={cn("flex flex-col min-h-0", isMobile ? "h-full" : "w-[55%] border-r")}>
              <ScrollArea className="flex-1">
                <div className="p-4 sm:p-5 space-y-4 sm:space-y-5">

                  {/* AI-optional briefing — derived facts render with no AI call.
                      What the bill does leads the card, so it's the first thing
                      read; where it's at, what happened and what to do follow.
                      Keyed so Read more resets per bill. */}
                  <BillBriefing
                    bill={billForPanels}
                    today={today}
                    dead={bill.dead}
                    deadExplanation={deadExplanation}
                    companionInfo={
                      hasLiveCompanion(bill) && bill.companion
                        ? {
                            heading: 'Its companion is still active',
                            body: (
                              <div className="space-y-2">
                                <p className="text-xs text-foreground/90">
                                  {bill.bill_number} stopped, but its companion{' '}
                                  <span className="font-semibold">{spacedBillNumber(bill.companion.bill_number)}</span>{' '}
                                  {bill.companion.enacted
                                    ? 'became law'
                                    : <>is still moving{bill.companion.status ? <> (now: {stageLabel(bill.companion.status)})</> : null}</>}
                                  . Follow it to keep up with this proposal.
                                </p>
                                <CompanionNote companion={bill.companion} onOpenCompanion={openCompanion} />
                              </div>
                            ),
                          }
                        : null
                    }
                    compact={isPreview}
                    description={<BillDescription key={bill.id} text={billDetails?.description || bill.description} />}
                    onNextStep={(action) => {
                      if (action === 'diff' || action === 'reports') setActiveTab('versions');
                      else if (action === 'testimony') goTo('testimony');
                      else if (action === 'contact') goTo('contact');
                    }}
                    actionButtons={mobileActionButtons}
                    footerAction={isMobile ? renderRemoveAction(true) : undefined}
                  />

                  {/* Both twins failed: still name the companion. */}
                  {bill.dead && bill.companion?.dead && (
                    <div className="space-y-2">
                      <p className="text-sm leading-relaxed">
                        Its companion, <span className="font-semibold">{spacedBillNumber(bill.companion.bill_number)}</span>, also stopped.
                      </p>
                      <CompanionNote companion={bill.companion} onOpenCompanion={openCompanion} />
                    </div>
                  )}

                  {/* Bill details */}
                  <div className="space-y-4">
                    <div data-bill-tour="introducers">
                      <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Introducers</h3>
                      <p className="text-sm">{billDetails?.introducer || 'N/A'}</p>
                    </div>
                    {/* Every committee the bill was referred to, in referral order.
                        Codes are tappable — an acronym alone is opaque. */}
                    <div data-bill-tour="committees">
                      <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Committee Assignment</h3>
                      <p className="text-sm">
                        {committeeCodes.length > 0
                          ? committeeCodes.map((code, i) => (
                              <span key={code}>
                                {i > 0 && ', '}
                                <Term variant="chip" billId={bill.id} term={resolveCommitteeTerm(code, committeeNames)}>
                                  {code}
                                </Term>
                              </span>
                            ))
                          : 'Not assigned'}
                      </p>
                    </div>
                  </div>

                  {/* Tags. On another org's board (public, Following, embed)
                      show that org's tags — carried on the board's bills — as
                      plain badges, for every viewer; the viewer's own org's
                      tag picker never appears there. On your own boards,
                      members get the picker for their org's tags. */}
                  {boardMode === 'active-boards' ? (
                    bill.tags && bill.tags.length > 0 && (
                      <div>
                        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Tags</h3>
                        <div className="flex flex-wrap gap-2">
                          {bill.tags.map((tag) => (
                            <Badge
                              key={tag.id}
                              variant="outline"
                              style={{ backgroundColor: tag.color || '#3b82f6', color: 'white' }}
                            >
                              {tag.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )
                  ) : activeTenant && (
                    <div>
                      <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Tags</h3>
                      <TagSelector billId={bill.id} />
                    </div>
                  )}

                  {/* Tracked By */}
                  {canSeeTracking && (
                    <div>
                      <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Tracked By</h3>
                      {bill.tracked_by && bill.tracked_by.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {bill.tracked_by.map((tracker) => (
                            <Badge key={tracker.id} variant="outline" className="text-xs">
                              {tracker.username || tracker.email || 'Unknown'}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">No one is tracking this bill.</p>
                      )}
                    </div>
                  )}
                </div>
              </ScrollArea>

              {/* Status change — pinned to bottom of left panel; org ADMINS only
                  (org statuses are tenant-scoped; workers and public users don't set them) */}
              {/* TEMPORARILY DISABLED: bill status change hidden
              {canChangeStatus && (
                <div className="border-t p-4 shrink-0 bg-muted/30">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Change Status</h3>
                  </div>
                  <div className="flex gap-2">
                    <Select value={selectedStatus} onValueChange={setSelectedStatus} disabled={!canEditBill}>
                      <SelectTrigger className="flex-1 h-9 text-sm" aria-label="Change status">
                        <SelectValue placeholder={!canEditBill ? "Only in 'My Bills'" : "Select status"} />
                      </SelectTrigger>
                      <SelectContent>
                        {KANBAN_COLUMNS.map((col) => (
                          <SelectItem key={col.id} value={col.id} className="cursor-pointer text-sm">
                            {col.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button onClick={handleSave} disabled={!selectedStatus || !canEditBill} size="sm" className="px-6 h-9">
                      Save
                    </Button>
                  </div>
                </div>
              )}
              */}
            </div>
            );

            const activityPanel = (
            <div data-bill-tour="updates" className="flex flex-col min-h-0 h-full">
              <div className="px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b shrink-0 flex items-center justify-between">
                <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Status Updates
                  {/* Mobile shows this count on the Updates tab pill instead. */}
                  {billDetails?.updates && (
                    <span className="ml-1.5 hidden text-muted-foreground sm:inline">({billDetails.updates.length})</span>
                  )}
                </h3>
                {user && (
                  <RefreshStatusesButton bill={bill} onRefresh={handleStatusUpdateRefresh} />
                )}
              </div>
              <ScrollArea className="flex-1">
                <div className="p-4 sm:p-5">
                  {billDetails?.updates && billDetails.updates.length > 0 ? (
                    <div className="space-y-3">
                      {billDetails.updates.map((update, index) => (
                        <div
                          key={`${billDetails.id}-update-${index}-${update.id || index}`}
                          className={cn(
                            "rounded-lg border p-3 text-sm transition-colors",
                            index === 0
                              ? "bg-card border-primary/20 shadow-sm"
                              : "bg-card/50 border-border/50"
                          )}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            {/* A bare "H"/"S" is meaningless without context. */}
                            <Term slug="chamber" variant="chip" billId={bill.id}>
                              <Badge variant={index === 0 ? "default" : "outline"} className="text-xs h-5 px-1.5">
                                {update.chamber}
                              </Badge>
                            </Term>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {parseLocalDate(update.date)?.toLocaleDateString('en-US', {
                                month: 'short', day: 'numeric', year: 'numeric'
                              })}
                            </span>
                          </div>
                          <p className={cn(
                            "text-xs leading-relaxed",
                            index === 0 ? "text-foreground" : "text-muted-foreground"
                          )}>
                            {update.statustext}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12 text-muted-foreground">
                      <FileText className="h-8 w-8 mx-auto mb-2 opacity-30" />
                      <p className="text-sm">No status updates</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>
            );

            if (isMobile) {
              return (
                <>
                  <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="flex-1 flex flex-col min-h-0">
                    {/* Tab switcher lives in the dialog header */}
                    {/* Status Updates is its own tab on mobile, so Overview no
                        longer stacks it below a long scroll. leftPanel is h-full
                        with its own ScrollArea and a pinned Change Status footer,
                        so this holds it to the available height (flex + min-h-0)
                        rather than letting it grow inside an outer overflow-auto —
                        which would nest two scrollers and unpin the footer. */}
                    <TabsContent value="overview" className={cn('flex-1 min-h-0 mt-0 flex flex-col data-[state=inactive]:hidden', FADE_IN)}>
                      {leftPanel}
                    </TabsContent>
                    <TabsContent value="versions" className={cn('flex-1 min-h-0 mt-0 flex flex-col data-[state=inactive]:hidden', FADE_IN)}>
                      <VersionsReportsTab billId={shownId ?? ""} versions={billDetails?.versions ?? []} reports={billDetails?.reports ?? []} />
                    </TabsContent>
                    <TabsContent value="comments" className={cn('flex-1 min-h-0 mt-0 flex flex-col data-[state=inactive]:hidden', FADE_IN)}>
                      <BillCommentsTab state={billComments} />
                    </TabsContent>
                    <TabsContent value="updates" className={cn('flex-1 min-h-0 mt-0 flex flex-col data-[state=inactive]:hidden', FADE_IN)}>
                      {activityPanel}
                    </TabsContent>
                  </Tabs>
                </>
              );
            }

            return (
              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="flex-1 flex flex-col min-h-0">
                {/* Tab switcher lives in the dialog header */}
                <TabsContent value="overview" className={cn('flex-1 min-h-0 mt-0 data-[state=inactive]:hidden', FADE_IN)}>
                  <div className="flex h-full min-h-0">
                    {leftPanel}
                    <div className="flex flex-col bg-muted/20 min-h-0 w-[45%]">
                      {activityPanel}
                    </div>
                  </div>
                </TabsContent>
                <TabsContent value="versions" className={cn('flex-1 min-h-0 mt-0 data-[state=inactive]:hidden', FADE_IN)}>
                  <VersionsReportsTab billId={shownId ?? ""} versions={billDetails?.versions ?? []} reports={billDetails?.reports ?? []} />
                </TabsContent>
                <TabsContent value="comments" className={cn('flex-1 min-h-0 mt-0 data-[state=inactive]:hidden', FADE_IN)}>
                  <BillCommentsTab state={billComments} />
                </TabsContent>
              </Tabs>
            );
          })()
        )}
      </DialogContent>
    </Dialog>
  );
}
