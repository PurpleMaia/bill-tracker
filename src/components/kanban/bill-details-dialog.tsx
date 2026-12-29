'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { SwipeSheet } from '@/components/ui/swipe-sheet';
import { CommentsTab } from '@/components/bill-dialog/comments-tab';
import { DialogHeader } from '@/components/bill-dialog/dialog-header';
import { OverviewTab } from '@/components/bill-dialog/overview-tab';
import { LINK, PANEL } from '@/components/bill-dialog/parts';
import { VersionsTab } from '@/components/bill-dialog/versions-tab';
import { TrackButton } from '@/components/search/track-button';
import { Button } from '@/components/ui/button';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { useBillComments } from '@/hooks/use-bill-comments';
import { BoneText } from '@/components/ui/bone';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { usePositions } from '@/hooks/use-positions';
import { useTrack } from '@/hooks/use-track';
import { draftSuffix } from '@/lib/bills/companions';
import { currentDrafts } from '@/lib/versions/bill-versions';
import { useTrackedBills } from '@/hooks/use-tracked-bills';
import type { BillStatus as DBBillStatus } from '@/db/types';
import { sectionForPath } from '@/lib/analytics/paths';
import { deriveBriefingFacts } from '@/lib/bills/bill-briefing-facts';
import { billActionHref, withBillParam, type LinkableBillTab } from '@/lib/bills/bill-dialog-url';
import { billTone, billWhenLine, billWhereLine, spacedNumber } from '@/lib/bills/bill-status-line';
import type { BoardMode } from '@/lib/bills/board-display';
import { getNextDeadline, isEnacted } from '@/lib/bills/dead-bill';
import { explainDeadBill, REVIVAL_NOTE } from '@/lib/bills/dead-bill-explanation';
import { isSessionOver, sessionOverTitle } from '@/lib/bills/session-years';
import { START_EARLY, deriveWhatToDo, withTestimonyProgress, type TodoItem } from '@/lib/bills/what-to-do';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';
import { APPEAR } from '@/lib/core/motion';
import { cn, todayHawaii } from '@/lib/core/utils';
import { data } from '@/lib/data-client';
import { contactButtonLabel } from '@/lib/legislators/contact-stage';
import { getGovernorStage } from '@/lib/legislators/governor-contact';
import { getTestimonyDeadline, HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { getDraftEligibility } from '@/lib/testimony/testimony-eligibility';
import { buildDocumentTimeline } from '@/lib/versions/document-timeline';
import type { Bill, BillDetails, StatusUpdate } from '@/types/legislation';
import type { TestimonyPosition } from '@/types/testimony';
import { BillBreakdownButton } from './bill-breakdown';
import { RemoveFromBoardDialog } from './remove-from-board-dialog';

export interface BillDetailsDialogProps {
  billID: string | null;
  isOpen: boolean;
  onClose: () => void;
  boardMode?: BoardMode;
  /** Page the Contact / Testimony pages' Back button returns to (set by UrlBillDetailsDialog). */
  returnTo?: string;
  /**
   * What the page already knows about the bill (a search result), so the header
   * and summary show at once while the rest loads. Bills on a board are found in
   * BillsProvider and need none.
   */
  seed?: Bill | null;
  /**
   * Offer Track. Set by Find Bills, where a bill may not be tracked yet; one
   * opened from a board always is.
   */
  canTrack?: boolean;
  /** Whether the bill is already tracked, when `canTrack`. */
  isTracked?: boolean;
  /**
   * Set by the user's own board views (kanban, spreadsheet) to show Remove from
   * board / Untrack. Explicit rather than inferred, so no other page offers it by accident.
   */
  allowBoardRemoval?: boolean;
  /** Tab to show when the dialog opens (e.g. `comments` from a notification link). */
  initialTab?: LinkableBillTab;
}

type TabId = 'overview' | 'versions' | 'comments';

/** The dialog keeps its content while it fades out, then forgets it. */
const CLOSE_RESET_MS = 300;
const DAY_MS = 24 * 60 * 60 * 1000;

const newestFirst = (updates: StatusUpdate[]) =>
  [...updates].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

export function BillDetailsDialog({
  billID,
  isOpen,
  onClose,
  boardMode = 'own',
  returnTo,
  seed = null,
  canTrack = false,
  isTracked = false,
  allowBoardRemoval = false,
  initialTab,
}: BillDetailsDialogProps) {
  const { bills, updateBill, viewMode, markBillSeen, testimonyStatuses, teamTestimony } = useBills();
  const { user, activeTenant } = useAuth();
  const { untrackBill } = useTrackedBills();
  const { positions, loading: loadingPositions, setPosition } = usePositions();
  const router = useRouter();
  const pathname = usePathname();
  const track = useTrack();
  const committeeNames = useCommitteeNames();

  // Hosts may pass billID null the moment the dialog closes; keep showing the
  // last bill until it has faded out (see the reset effect below).
  const [shownId, setShownId] = useState<string | null>(billID);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  // The chosen draft or report, and whether a phone shows it instead of the list.
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [documentOpen, setDocumentOpen] = useState(false);
  if (billID !== null && billID !== shownId) {
    setShownId(billID);
    setActiveTab(initialTab ?? 'overview');
    setDocumentId(null);
    setDocumentOpen(false);
  }

  // Set while leaving for Contact / Testimony: the dialog stays up until the
  // next page renders, so ignore dismissals meanwhile (closing would pop the
  // history entry the user is about to come back to).
  const [leaving, setLeaving] = useState(false);
  const [isUntracking, setIsUntracking] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    // Browser back/forward mid-navigation abandons it.
    const reset = () => setLeaving(false);
    window.addEventListener('popstate', reset);
    return () => window.removeEventListener('popstate', reset);
  }, [leaving]);

  const [details, setDetails] = useState<BillDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The bill whose Companion badge led here, for "Back to HB 1427".
  const [cameFrom, setCameFrom] = useState<{ companionId: string; number: string } | null>(null);

  // Loaded here, not in the Comments tab: inactive tabs unmount, and the tab
  // shows the count before it is opened.
  const comments = useBillComments(shownId, isTracked);

  // A bill on the user's board is in context; one from Find Bills comes as the
  // seed; one opened from a link waits for its details.
  const contextBill = useMemo(() => bills.find((b) => b.id === shownId), [bills, shownId]);
  const loaded = details?.id === shownId ? details : null;
  const bill: Bill | null = contextBill ?? loaded ?? (seed?.id === shownId ? seed : null);
  const loading = useHeldLoading(!loaded && !failed);
  const countingComments = useHeldLoading(!!user && comments.loading);
  // Opened from a link, the header has nothing to show until the details do.
  const headerBill = loading && bill === loaded ? null : bill;

  useEffect(() => {
    if (isOpen && billID) track('bill_opened', { billId: billID, section: sectionForPath(pathname) });
  // track/pathname are read at open time only; re-running on them would re-log.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, billID]);

  useEffect(() => {
    if (!isOpen || !billID) return;
    let current = true;
    setFailed(false);
    data.bills
      .getBillDetails({ billId: billID })
      .then((next) => {
        if (current) setDetails({ ...next, updates: newestFirst(next.updates ?? []) });
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => { current = false; };
  }, [isOpen, billID, attempt]);

  useEffect(() => {
    if (isOpen) return;
    setLeaving(false);
    const timer = setTimeout(() => {
      setShownId(null);
      setDetails(null);
      setFailed(false);
      setCameFrom(null);
    }, CLOSE_RESET_MS);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Opening a bill, or checking it for updates, clears its "New" mark.
  const seenId = isOpen ? loaded?.id : undefined;
  const seenCount = loaded?.updates.length ?? 0;
  useEffect(() => {
    if (seenId) markBillSeen(seenId, seenCount);
  }, [seenId, seenCount, markBillSeen]);

  // A link asked for a specific tab: switch to it when that bill opens.
  useEffect(() => {
    if (isOpen && initialTab) setActiveTab(initialTab);
  }, [isOpen, billID, initialTab]);

  const documents = useMemo(
    () => buildDocumentTimeline(loaded?.versions, loaded?.reports, loaded?.updates, committeeNames),
    [loaded, committeeNames],
  );

  if (!shownId) return null;

  const openCompanion = () => {
    if (!bill?.companion) return;
    setCameFrom({ companionId: bill.companion.id, number: bill.bill_number });
    router.push(withBillParam(window.location.search, bill.companion.id));
  };
  const goTo = (action: 'testimony' | 'contact') => {
    if (!bill || leaving) return;
    setLeaving(true);
    router.push(billActionHref(bill.id, action, returnTo));
  };
  const openDocument = (id: string) => {
    setDocumentId(id);
    setDocumentOpen(true);
    setActiveTab('versions');
  };

  const companionTracked = bills.some((b) => b.id === bill?.companion?.id);
  const view = bill ? describe(bill, loaded, committeeNames, documents, companionTracked, positions[bill.id] ?? null, {
    mine: testimonyStatuses[bill.id],
    team: teamTestimony[bill.id]?.submittedBy ?? [],
  }) : null;
  const backTo = cameFrom && cameFrom.companionId === shownId ? cameFrom.number : null;

  // Remove / Untrack only on the user's own board: not Find Bills, the calendar,
  // another org's board, or signed out.
  const onOwnBoard = allowBoardRemoval && boardMode !== 'active-boards' && !!user;
  const canRemoveFromBoard = onOwnBoard && activeTenant?.orgRole === 'admin';
  // Mirrors protected-kanban-board's shouldShowUnadoptButton for non-admins.
  const canUntrack = onOwnBoard && !canRemoveFromBoard && viewMode === 'my-bills';
  const removeClass = cn(LINK, 'text-lehua');
  const officialUrl = loaded?.bill_url || bill?.bill_url;

  const tabs: { id: TabId; label: string; count: number; counting?: boolean }[] = [
    { id: 'overview', label: 'Overview', count: 0 },
    { id: 'versions', label: 'Versions and reports', count: (loaded?.versions?.length ?? 0) + (loaded?.reports?.length ?? 0), counting: loading },
    { id: 'comments', label: 'Comments', count: user ? comments.comments.length : 0, counting: countingComments },
  ];
  const panelClass = 'min-h-0 flex-1 overflow-y-auto focus-visible:outline-none md:overflow-hidden';

  return (
    <SwipeSheet
      open={isOpen}
      onClose={onClose}
      locked={leaving}
      label={bill ? undefined : 'Bill details'}
      header={
        <DialogHeader
          bill={headerBill}
          when={{ lead: view?.when.lead ?? '', rest: bill?.dead && failed && !loaded ? '' : view?.when.rest ?? '' }}
          loading={loading}
          committeeAssignment={loaded?.committee_assignment ?? bill?.committee_assignment}
          helpButton={
            bill && <BillBreakdownButton bill={panelBill(bill, loaded)} currentStatus={view!.status} deadlineName={view!.deadlineName} />
          }
          backTo={backTo}
          onBack={() => router.back()}
          onOpenCompanion={openCompanion}
          drafts={bill ? bill.drafts || currentDrafts(loaded?.versions.map((v) => v.label) ?? []) || draftSuffix(bill.bill_number) : ''}
        />
      }
    >
      <TabsPrimitive.Root
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as TabId)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsPrimitive.List
          aria-label="Bill views"
          className="flex shrink-0 gap-5 overflow-x-auto border-b border-rule px-4 [scrollbar-width:none] md:gap-6 md:px-6 [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map(({ id, label, count, counting }) => (
            <TabsPrimitive.Trigger
              key={id}
              value={id}
              className="group/tab grid whitespace-nowrap border-b-[3px] border-transparent pb-[9px] pt-3 text-left text-sm text-ink-muted hover:text-ink focus-visible:outline-none data-[state=active]:border-ulu data-[state=active]:font-bold data-[state=active]:text-ink"
            >
              {/* The bold width is always reserved, so choosing a tab moves nothing. */}
              <span className="col-start-1 row-start-1 rounded-sm outline-offset-4 outline-ring group-focus-visible/tab:outline group-focus-visible/tab:outline-2">{label}<TabCount count={count} counting={counting} /></span>
              <span aria-hidden="true" className="invisible col-start-1 row-start-1 h-0 font-bold">{label}<TabCount count={count} counting={counting} /></span>
            </TabsPrimitive.Trigger>
          ))}
        </TabsPrimitive.List>

        {failed && !loaded ? (
          <div role="alert" className={cn('min-h-0 flex-1', PANEL, APPEAR)}>
            <h3 className="font-display text-lg font-extrabold leading-6">We could not load this bill</h3>
            <p className="mb-4 mt-1 text-[15px] leading-[23px]">Check your connection and try again.</p>
            <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
          </div>
        ) : (
          <>
            <TabsPrimitive.Content value="overview" data-tab-panel className={cn(panelClass, APPEAR)}>
              {bill && view && (
                <OverviewTab
                  key={shownId}
                  bill={bill}
                  details={loaded}
                  loading={loading || loadingPositions}
                  position={positions[bill.id] ?? null}
                  onPosition={(position) => void setPosition(bill.id, position)}
                  canTakeSide={view.canContact}
                  where={view.where}
                  whereNote={view.whereNote}
                  todo={view.todo}
                  todoNote={view.todoNote}
                  contactLabel={view.contactLabel}
                  signedIn={!!user}
                  busy={leaving}
                  companionTracked={companionTracked}
                  conferees={view.conferees}
                  documents={documents}
                  // Another org's board shows that org's tags, never the viewer's own picker.
                  tags={boardMode === 'active-boards' ? 'badges' : activeTenant ? 'picker' : 'none'}
                  showTrackers={boardMode !== 'active-boards' && activeTenant?.orgRole === 'admin'}
                  onAction={goTo}
                  onOpenDocument={openDocument}
                  onOpenCompanion={openCompanion}
                  onRefresh={(description, committee_assignment, introducers, updates) => {
                    const sorted = newestFirst(updates);
                    setDetails((prev) => prev && { ...prev, description, committee_assignment, introducer: introducers, updates: sorted });
                    updateBill(bill.id, { description, latest_update: sorted[0] ?? null });
                  }}
                />
              )}
            </TabsPrimitive.Content>
            <TabsPrimitive.Content value="versions" data-tab-panel className={cn(panelClass, APPEAR)}>
              <VersionsTab
                key={shownId}
                billId={shownId}
                loading={loading}
                documents={documents}
                introduced={loaded?.updates.at(-1)?.date ?? null}
                awaited={view?.awaited ?? null}
                selectedId={documentId}
                opened={documentOpen}
                onSelect={openDocument}
                onBack={() => setDocumentOpen(false)}
              />
            </TabsPrimitive.Content>
            <TabsPrimitive.Content value="comments" data-tab-panel className={cn(panelClass, APPEAR)}>
              <CommentsTab
                key={`${shownId}:${activeTenant?.tenantId ?? ''}`}
                billId={shownId}
                state={comments}
                trackButton={
                  canTrack && bill && !isTracked ? (
                    <TrackButton bill={bill} billId={bill.id} billNumber={bill.bill_number} label="Track this bill" size="default" />
                  ) : null
                }
              />
            </TabsPrimitive.Content>
          </>
        )}
      </TabsPrimitive.Root>

      <footer className="flex min-h-[57px] shrink-0 items-center justify-between gap-4 border-t border-rule px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 text-sm md:px-6">
        {officialUrl ? (
          <a href={toPublicCapitolUrl(officialUrl)} target="_blank" rel="noopener noreferrer" className={LINK}>
            Official bill page
            <NewTabHint />
          </a>
        ) : <span />}
        {canRemoveFromBoard && bill ? (
          <RemoveFromBoardDialog
            bill={bill}
            onRemoved={onClose}
            trigger={<button type="button" className={removeClass}>Remove from board</button>}
          />
        ) : canUntrack && bill ? (
          <button
            type="button"
            className={removeClass}
            disabled={isUntracking}
            onClick={async () => {
              setIsUntracking(true);
              try {
                if (await untrackBill(bill.id)) onClose();
              } finally {
                setIsUntracking(false);
              }
            }}
          >
            Stop tracking
          </button>
        ) : canTrack && bill ? (
          <TrackButton
            key={bill.id}
            bill={bill}
            billId={bill.id}
            billNumber={bill.bill_number}
            initialTracked={isTracked}
            label={`Track ${spacedNumber(bill.bill_number)}`}
          />
        ) : null}
      </footer>
    </SwipeSheet>
  );
}

/**
 * Helpers that expect full details get them, or the known bill with no
 * documents. The two are not merged: the details' intentional `undefined`
 * fields would overwrite real values.
 */
function panelBill(bill: Bill, details: BillDetails | null): BillDetails {
  return details ?? { ...(bill as BillDetails), updates: [], versions: [], reports: [] };
}

/** Everything the dialog says about where the bill stands and what to do next. */
function TabCount({ count, counting }: { count: number; counting?: boolean }) {
  // Two spans, not one restyled, so the number gets its own fade-in.
  if (counting) return <> <BoneText key="bone">(0)</BoneText></>;
  return count > 0 ? <> <span key="count" className={APPEAR}>({count})</span></> : null;
}

function describe(
  bill: Bill,
  details: BillDetails | null,
  committeeNames: ReturnType<typeof useCommitteeNames>,
  documents: ReturnType<typeof buildDocumentTimeline>,
  companionTracked: boolean,
  position: TestimonyPosition | null,
  progress: Parameters<typeof withTestimonyProgress>[1],
) {
  const now = new Date();
  const today = todayHawaii();
  const full = panelBill(bill, details);
  const status = details?.current_bill_status || bill.current_bill_status;
  const committees = details?.committee_assignment || bill.committee_assignment || null;
  const updates = details?.updates ?? (bill.latest_update ? [bill.latest_update] : []);
  const deadlines = deadlinesForYear(bill.year);
  const line = {
    bill_number: bill.bill_number,
    status,
    dead: bill.dead,
    companion: bill.companion,
    committee_assignment: committees,
  };
  const tone = billTone(line);
  const facts = deriveBriefingFacts(full, today);

  // Before the details arrive this is a guess from the latest update; the header
  // shows it only as a skeleton of the right length.
  const stopped = bill.dead
    ? explainDeadBill({ billNumber: bill.bill_number, billStatus: status, committeeAssignment: committees }, updates, deadlines, today, !details)
    : null;
  const deadline = !bill.dead && committees
    ? getNextDeadline(bill.bill_number, status as DBBillStatus, committees, deadlines, today)
    : null;

  // The hearing window decides eligibility too, so testimony closes once THIS
  // hearing has passed and not only at the session's last deadline.
  const latestText = updates[0]?.statustext ?? null;
  const hearing = getTestimonyDeadline({ billStatus: status as DBBillStatus, latestStatusText: latestText, now });
  const draftEligibility = getDraftEligibility({
    dead: bill.dead,
    billStatus: status as DBBillStatus,
    committeeAssignment: committees,
    deadlines,
    today,
    hearingPassed: hearing.hearingPassed,
    latestStatusText: latestText,
    billYear: bill.year,
  });

  const sessionOver = isSessionOver(bill);
  const canContact = !sessionOver && !bill.dead && !isEnacted(status as DBBillStatus);
  const canWrite = !sessionOver && draftEligibility.allowed;
  const governorStage = getGovernorStage(status, details?.updates);
  const toGovernor = governorStage === 'awaitingGovernor' || governorStage === 'intentToVeto';

  const latestDraft = documents.entries.find((e) => e.kind === 'draft');
  let todo: TodoItem[] = deriveWhatToDo({
    facts,
    status,
    dead: bill.dead,
    companion: bill.companion,
    companionTracked,
    latestDraftName: latestDraft?.name ?? null,
    hearingAt: hearing.hearingAt,
    position,
    deadlineDaysAway: deadline ? Math.ceil((new Date(`${deadline.date}T00:00:00`).getTime() - now.getTime()) / DAY_MS) : null,
    now,
  });
  // Writing and contacting stay within reach whenever they are possible, and
  // never show when they are not.
  todo = todo.filter((item) =>
    item.kind === 'testimony' ? canWrite
      : item.kind === 'contact' ? canContact
        // A companion from the same past session is not moving either; a law is still worth reading.
        : item.kind === 'companion' ? !sessionOver || !!bill.companion?.enacted : true);
  if (canWrite && !todo.some((i) => i.kind === 'testimony')) {
    todo.push(START_EARLY);
  }
  if (canContact && !todo.some((i) => i.kind === 'contact')) {
    todo.push({
      kind: 'contact',
      title: toGovernor ? 'Tell the Governor where you stand' : 'Tell your legislators where you stand',
      detail: null,
    });
  }

  todo = withTestimonyProgress(todo, progress);

  const where = billWhereLine(line, updates, committeeNames, {
    stoppedSummary: stopped?.summary,
    deadlineSentence: deadline ? facts.standing : null,
    description: facts.standing,
  });
  const upcoming = hearing.hearingAt && hearing.hearingAt > now && !bill.dead ? hearing.hearingAt : null;

  return {
    status,
    canContact,
    when: billWhenLine(line, updates, committeeNames, now, stopped?.summary),
    where,
    // With a companion still moving, that is the better news.
    whereNote: stopped?.showRevivalNote && tone !== 'moving' ? REVIVAL_NOTE : null,
    deadlineName: deadline?.name ?? null,
    conferees: facts.conferees,
    todo,
    todoNote:
      tone === 'law'
        ? 'This bill is now law, so there is nothing left to ask for.'
        : bill.dead
          ? todo.length === 0 ? 'This bill has stopped, so there is nothing to do right now.' : null
          : sessionOver ? `${sessionOverTitle(bill.year)}, so there is nothing left to ask for.`
          : canWrite ? null : facts.testimony.message,
    contactLabel: contactButtonLabel(toGovernor ? 'governor' : null),
    awaited:
      upcoming && where.lead
        ? {
            committee: where.lead,
            day: upcoming.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: HAWAII_TIME_ZONE }),
          }
        : null,
  };
}
