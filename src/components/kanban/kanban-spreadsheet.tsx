'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { Bill } from '@/types/legislation';
import { SessionYearChip } from '@/components/bills/session-year-chip';
import { TagChip } from '@/components/tags/tag-chip';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { NewTag } from '@/components/ui/new-tag';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Term } from '@/components/ui/term';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { useKanbanBoard } from '@/hooks/contexts/kanban-board-context';
import { useBoardLoading } from '@/hooks/bills/use-board-loading';
import { useBillDialogParam } from '@/hooks/use-bill-dialog-param';
import { useContacts } from '@/hooks/use-contacts';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { useIsMobile } from '@/hooks/use-mobile';
import { billActionHref, stripBillParam } from '@/lib/bills/bill-dialog-url';
import { filterBills } from '@/lib/bills/bill-filters';
import { billStagePhrase, billTone, scheduledHearing, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { hasNewUpdate } from '@/lib/bills/bill-views';
import { cardUpdate, deadlineShort, shortStatusText, spellOutCountdown } from '@/lib/bills/card-facts';
import { draftSuffix, plainNumber } from '@/lib/bills/companions';
import { parseCommittees } from '@/lib/bills/dead-bill';
import { getLegislativePhase, PHASE_LABELS } from '@/lib/bills/kanban-columns';
import { billNextStep, testimonyButtonLabel } from '@/lib/bills/next-step';
import { isPastSessionYear } from '@/lib/bills/session-years';
import { FIRST_DIRECTION, orderTable, type SortDirection, type TableSortKey } from '@/lib/bills/table-order';
import { APPEAR } from '@/lib/core/motion';
import { cn, formatBillHeadline, formatRelativeDate } from '@/lib/core/utils';
import { resolveStatusTerm } from '@/lib/glossary/resolvers';
import { contactButtonLabel } from '@/lib/legislators/contact-stage';
import { committeePlainName } from '@/lib/testimony/committees';
import { currentDraftHint } from '@/lib/versions/bill-versions';
import { BoardNoMatches } from './board-no-matches';
import { CompanionBadge } from './companion-chip';
import { UrlBillDetailsDialog } from './url-bill-details-dialog';

// ─── What a row says ─────────────────────────────────────────

/** One bill in words, for the table row and the phone list. */
interface RowFacts {
  bill: Bill;
  drafts: string;
  headline: string;
  stage: string;
  phase: string;
  tone: ReturnType<typeof billTone>;
  isNew: boolean;
  /** When something is next due: "Hearing Fri, Feb 12, 9:00 AM". */
  when: string | null;
  /** `when` is behind us, or only says that nothing is set. */
  quietWhen: boolean;
  /** What to do about it, with the time left. */
  action: { kind: 'testimony' | 'contact'; label: string; left: string | null; soon: boolean } | null;
  /** Said in place of an action that is done or too late. */
  done: { label: string; good: boolean } | null;
  update: { lead: string; rest: string } | null;
}

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function rowFacts(
  bill: Bill,
  { act, contacts, testimonyState, teamTestified, seen, now }: {
    act: boolean;
    contacts: Parameters<typeof billNextStep>[1]['contacts'];
    testimonyState: 'draft' | 'submitted' | undefined;
    teamTestified: boolean;
    seen: number | undefined;
    now: Date;
  },
): RowFacts {
  const text = bill.latest_update?.statustext ?? null;
  const input = { bill_number: bill.bill_number, status: bill.current_bill_status, dead: bill.dead, companion: bill.companion };
  const next = billNextStep(bill, { act, testimonyState, teamTestified, contacts, now });
  const { nextDeadline, deadlineDaysAway, needsHearingBy, testimonyDeadline } = next;
  const news = bill.latest_update
    ? cardUpdate(bill.latest_update, { status: bill.current_bill_status, committeeAssignment: bill.committee_assignment }, now)
    : null;
  const hearing = bill.dead ? null : scheduledHearing(bill.current_bill_status, text);
  const awaiting = !bill.dead && next.contactStage === 'hearing';

  const when = hearing
    ? news?.lead ?? null
    : nextDeadline
      ? `${needsHearingBy ? 'Needs a hearing' : 'Deadline'} by ${shortDate(nextDeadline.date)}`
      : awaiting ? 'No hearing set' : null;

  const left = next.action === 'testimony'
    ? testimonyDeadline?.countdown && !next.teamDone ? spellOutCountdown(testimonyDeadline.countdown) : null
    : needsHearingBy && nextDeadline && deadlineDaysAway !== null && deadlineDaysAway <= 14
      ? deadlineShort(nextDeadline.date, deadlineDaysAway)
      : null;

  return {
    bill,
    drafts: bill.drafts || draftSuffix(bill.bill_number),
    headline: formatBillHeadline(bill) ?? bill.description,
    stage: billStagePhrase(input, text),
    phase: PHASE_LABELS[getLegislativePhase(bill.current_bill_status)],
    tone: billTone(input),
    isNew: hasNewUpdate(bill.update_count, seen),
    when,
    quietWhen: hearing ? hearing <= now : !nextDeadline,
    action: next.action && {
      kind: next.action,
      label: next.action === 'testimony'
        ? testimonyButtonLabel({ state: testimonyState, teamDone: next.teamDone })
        : contactButtonLabel(next.contactStage),
      left,
      soon: next.soon,
    },
    done: next.action
      ? null
      : testimonyState === 'submitted'
        ? { label: 'You testified', good: true }
        : next.contactCovered
          ? { label: 'Contacted', good: true }
          : hearing && testimonyDeadline?.hearingPassed ? { label: 'Testimony closed', good: false } : null,
    // A hearing's date is under "What's next": say here that the notice went out.
    update: bill.latest_update && news && {
      lead: formatRelativeDate(bill.latest_update.date, now),
      rest: hearing ? `Hearing set${news.rest ? ` ${news.rest}` : ''}` : shortStatusText(bill.latest_update.statustext, bill.committee_assignment),
    },
  };
}

// ─── Shared pieces ───────────────────────────────────────────

function DocketNumber({ row, showYear }: { row: RowFacts; showYear: boolean }) {
  const { bill, drafts } = row;
  return (
    <>
      <span className="docket shrink-0 text-[15px] text-ulu">
        {plainNumber(bill.bill_number)}
        {drafts && <span title={currentDraftHint(drafts)} className="ml-1.5 text-[13px] font-medium opacity-80">{drafts}</span>}
      </span>
      {(showYear || isPastSessionYear(bill.year)) && <SessionYearChip year={bill.year} />}
    </>
  );
}

const STAGE_PILL = 'inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold leading-[18px]';

function StagePill({ row, className }: { row: RowFacts; className?: string }) {
  const { bg, text } = TONE_CLASS[row.tone];
  return <span className={cn(STAGE_PILL, bg, text, className)}>{row.stage}</span>;
}

/** The same whole-row tint a stopped bill's card wears. */
const ROW_TINT: Partial<Record<RowFacts['tone'], string>> = {
  failed: 'bg-lehua-50 hover:bg-lehua-100/70',
  moving: 'bg-ochre-50 hover:bg-ochre-100/70',
};
const PLAIN_ROW = 'bg-paper-raised hover:bg-paper-sunk/60';

// ─── Laptop: the table ───────────────────────────────────────

const CELL = 'px-3 py-2.5 align-top text-sm leading-5 first:pl-4 last:pr-4';
/** Columns that don't fit are dropped, never scrolled to: bill details has them. */
const UPDATE_COL = 'hidden min-[1120px]:table-cell';
const TAGS_COL = 'hidden xl:table-cell';
const COMMITTEES_COL = 'hidden min-[1400px]:table-cell';

function SortHeader({ label, sortKey, sort, onSort, className, name = label }: {
  label: string;
  sortKey: TableSortKey;
  sort: { key: TableSortKey; direction: SortDirection };
  onSort: (key: TableSortKey) => void;
  className?: string;
  /** What it sorts by, where the label says something else. */
  name?: string;
}) {
  const active = sort.key === sortKey;
  const direction = active ? sort.direction : FIRST_DIRECTION[sortKey];
  const Arrow = direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn(HEAD, className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        aria-label={`${label}. Sort by ${name.toLowerCase()}`}
        className={cn(
          'group/sort -mx-1.5 inline-flex h-8 items-center gap-1 rounded px-1.5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          active && 'text-ink',
        )}
      >
        {label}
        <Arrow className={cn('h-3.5 w-3.5', !active && 'opacity-0 group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60')} aria-hidden="true" />
      </button>
    </th>
  );
}

const HEAD =
  'sticky top-0 z-10 bg-paper px-3 py-1 text-left text-[13px] font-bold text-ink-muted shadow-[inset_0_-1px_hsl(var(--rule))] first:pl-4 last:pr-4';

function TableRow({ row, showYear, showTags, onOpen, onOpenCompanion, onAct }: {
  row: RowFacts;
  showYear: boolean;
  showTags: boolean;
  onOpen: () => void;
  onOpenCompanion: () => void;
  onAct: (kind: 'testimony' | 'contact') => void;
}) {
  const names = useCommitteeNames();
  const { bill, action, done, update } = row;
  const committees = bill.committee_assignment ? parseCommittees(bill.committee_assignment) : [];
  const stopped = bill.dead;
  // The committee it waits on now, in a referral to several.
  const here = !stopped && committees.length > 1 && bill.committee_step?.length ? bill.committee_step.join('/').toUpperCase() : null;

  return (
    // The whole row opens the bill with a mouse; the headline is the button for
    // keyboards and screen readers, so the table keeps its own meaning.
    <tr onClick={onOpen} className={cn('cursor-pointer border-b border-rule transition-colors duration-100', ROW_TINT[row.tone] ?? PLAIN_ROW)}>
      <td className={CELL}>
        <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1">
          <DocketNumber row={row} showYear={showYear} />
        </div>
        {row.tone !== 'moving' && <CompanionBadge bill={bill} onOpenCompanion={onOpenCompanion} className="-ml-1.5 mt-1 whitespace-nowrap border-transparent bg-transparent px-1.5" />}
      </td>

      <th scope="row" className={cn(CELL, 'text-left font-normal')}>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onOpen(); }}
          className={cn(
            'line-clamp-2 rounded-sm text-left font-display text-base font-bold leading-[21px] tracking-[-0.01em] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            row.tone === 'failed' && 'text-ink-muted',
          )}
          aria-label={`View details for ${bill.bill_number}: ${row.headline}${row.isNew ? '. New update' : ''}`}
        >
          {row.headline}
        </button>
        {/* "Water" alone says little: the first line of what it does, all of it on hover. */}
        {bill.description && bill.description !== row.headline && (
          <p className="truncate text-[13px] leading-[19px] text-ink-muted" title={bill.description}>{bill.description}</p>
        )}
      </th>

      <td className={CELL}>
        <Term variant="chip" billId={bill.id} term={resolveStatusTerm(bill.current_bill_status)} className="max-w-full">
          <StagePill row={row} />
        </Term>
        {/* The Governor's steps name themselves. */}
        {PHASE_LABELS[getLegislativePhase(bill.current_bill_status)] !== 'Governor' && (
          <p className="mt-0.5 pl-2.5 text-[13px] leading-[18px] text-ink-muted">{row.phase}</p>
        )}
      </td>

      <td className={CELL}>
        {row.when && <p className={cn(row.quietWhen ? 'text-ink-muted' : 'font-bold')}>{row.when}</p>}
        {action && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2">
            {action.soon ? (
              // Filled only when it is due within two days, like the cards.
              <Button
                size="xs"
                variant="act"
                className="h-7 text-[13px]"
                onClick={(e) => { e.stopPropagation(); onAct(action.kind); }}
                aria-label={`${action.label} for ${bill.bill_number}`}
              >
                {action.label}
              </Button>
            ) : (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onAct(action.kind); }}
                className="rounded-sm font-semibold text-alaea-800 underline decoration-1 underline-offset-[3px] hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`${action.label} for ${bill.bill_number}`}
              >
                {action.label}
              </button>
            )}
            {action.left && <span className="text-[13px] tabular-nums">{action.left}</span>}
          </p>
        )}
        {done && <p className={cn('text-[13px] font-semibold', done.good ? 'text-kalo' : 'text-ink-muted')}>{done.label}</p>}
      </td>

      <td className={cn(CELL, UPDATE_COL)}>
        {update && (
          <div className="flex items-start justify-between gap-2" title={bill.latest_update?.statustext}>
            <p className="line-clamp-2"><span className="font-bold">{update.lead}</span> · {update.rest}</p>
            {row.isNew && <NewTag solid />}
          </div>
        )}
      </td>

      <td className={cn(CELL, COMMITTEES_COL, 'text-[13px] text-ink-muted')}>
        <span className="line-clamp-2" title={committees.map((code) => `${committeePlainName(code, names)} (${code})`).join(', ')}>
          {committees.map((code, i) => (
            <React.Fragment key={code}>
              {i > 0 && ', '}
              <span className={cn(code.toUpperCase() === here && 'font-bold text-ink')}>{committeePlainName(code, names)}</span>
            </React.Fragment>
          ))}
        </span>
      </td>

      {showTags && (
        <td className={cn(CELL, TAGS_COL)}>
          <div className="flex flex-wrap gap-1">
            {bill.tags?.map((tag) => <TagChip key={tag.id} tag={tag} />)}
          </div>
        </td>
      )}
    </tr>
  );
}

// ─── Phones: the same facts as a list ────────────────────────

function PhoneRow({ row, showYear, onOpen }: { row: RowFacts; showYear: boolean; onOpen: () => void }) {
  const { action, done, update } = row;
  return (
    <li className="border-b border-rule">
      <button
        type="button"
        onClick={onOpen}
        className={cn('block w-full px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', ROW_TINT[row.tone] ?? PLAIN_ROW)}
      >
        <span className="flex min-h-6 items-center gap-2">
          <DocketNumber row={row} showYear={showYear} />
          {row.isNew && <NewTag solid />}
          <StagePill row={row} className="ml-auto min-w-0" />
        </span>
        <span className={cn('mt-0.5 line-clamp-2 font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]', row.tone === 'failed' && 'text-ink-muted')}>{row.headline}</span>
        {/* News you haven't seen, or all there is to say when nothing is next. */}
        {update && (row.isNew || !(row.when || action)) && (
          <span className="mt-1 line-clamp-2 text-sm leading-5"><span className="font-bold">{update.lead}</span> · {update.rest}</span>
        )}
        {(row.when || action || done) && (
          <span className="mt-1 block text-sm leading-5">
            {row.when && <span className={cn('block', row.quietWhen ? 'text-ink-muted' : 'font-bold')}>{row.when}</span>}
            {action && <span className="block text-alaea-800"><span className="font-semibold">{action.label}</span>{action.left && ` ${action.left}`}</span>}
            {done && <span className={cn('block font-semibold', done.good ? 'text-kalo' : 'text-ink-muted')}>{done.label}</span>}
          </span>
        )}
      </button>
    </li>
  );
}

const PHONE_SORTS: { key: TableSortKey; label: string }[] = [
  { key: 'next', label: 'Nearest date' },
  { key: 'update', label: 'Latest update' },
  { key: 'stage', label: 'Stage' },
  { key: 'number', label: 'Bill number' },
];

function RowBones() {
  return (
    <Bones>
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex items-start gap-6 border-b border-rule bg-paper-raised px-4 py-3">
          <div className="flex-1 space-y-2"><Bone className="h-3.5 w-24" /><Bone className={cn('h-4', i % 2 ? 'w-3/4' : 'w-1/2')} /></div>
          <Bone className="h-5 w-28 rounded-full" />
          <div className="hidden w-52 space-y-2 md:block"><Bone className="h-3.5 w-44" /><Bone className="h-3.5 w-28" /></div>
          <div className="hidden w-60 space-y-2 min-[1120px]:block"><Bone className="h-3.5" /><Bone className="h-3.5 w-1/2" /></div>
        </div>
      ))}
    </Bones>
  );
}

// ─── The view ────────────────────────────────────────────────

/**
 * Every tracked bill as one row: what it is, where it stands, what is next and
 * what just happened. Nearest date first, like the board's columns.
 */
export function KanbanSpreadsheet() {
  const { user } = useAuth();
  const { bills, seenUpdates, testimonyStatuses, teamTestimony, showArchived } = useBills();
  const { searchQuery, selectedTagIds, selectedYears, deadFilter, newOnlyIds } = useKanbanBoard();
  const contacts = useContacts();
  const isPhone = useIsMobile();
  const router = useRouter();
  const { open: openBill } = useBillDialogParam();
  const loading = useHeldLoading(useBoardLoading(true));

  const [sort, setSort] = useState<{ key: TableSortKey; direction: SortDirection }>({ key: 'next', direction: 'asc' });
  const handleSort = useCallback((key: TableSortKey) => {
    setSort((s) => (s.key === key
      ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: FIRST_DIRECTION[key] }));
  }, []);

  const rows = useMemo(() => {
    const now = new Date();
    const shown = filterBills(bills, { searchQuery, selectedTagIds, selectedYears, deadFilter, newOnlyIds });
    return orderTable(shown, sort.key, sort.direction, now).map((bill) =>
      rowFacts(bill, {
        act: !!user,
        contacts: contacts.items,
        testimonyState: testimonyStatuses[bill.id],
        teamTestified: (teamTestimony[bill.id]?.submittedBy.length ?? 0) > 0,
        seen: seenUpdates?.[bill.id],
        now,
      }),
    );
  }, [bills, searchQuery, selectedTagIds, selectedYears, deadFilter, newOnlyIds, sort, user, contacts.items, testimonyStatuses, teamTestimony, seenUpdates]);

  const act = (billId: string, kind: 'testimony' | 'contact') =>
    router.push(billActionHref(billId, kind, stripBillParam(window.location.pathname + window.location.search)));

  const count = `${rows.length} bill${rows.length === 1 ? '' : 's'}`;
  const showTags = rows.some(({ bill }) => (bill.tags?.length ?? 0) > 0);

  return (
    <>
      {loading ? (
        <div className="min-h-0 flex-1 overflow-hidden" aria-busy="true"><RowBones /></div>
      ) : rows.length === 0 && bills.length > 0 ? (
        <BoardNoMatches withStatus />
      ) : rows.length === 0 ? (
        <p className="px-6 py-16 text-center text-ink-muted">No bills yet.</p>
      ) : isPhone ? (
        <div className={cn('min-h-0 flex-1 overflow-y-auto', APPEAR)}>
          <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-2">
            <p className="text-sm font-bold">{count}</p>
            <Select value={sort.key} onValueChange={(v) => setSort({ key: v as TableSortKey, direction: FIRST_DIRECTION[v as TableSortKey] })}>
              <SelectTrigger aria-label="Sort by" className="h-10 w-auto gap-1.5 border-rule-strong bg-paper-raised px-3 text-sm font-semibold"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PHONE_SORTS.map(({ key, label }) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <ul>
            {rows.map((row) => <PhoneRow key={row.bill.id} row={row} showYear={showArchived} onOpen={() => openBill(row.bill.id)} />)}
          </ul>
        </div>
      ) : (
        <div className={cn('min-h-0 w-full flex-1 overflow-y-auto', APPEAR)}>
          <table className="w-full table-fixed border-separate border-spacing-0 [&_tbody>tr>*]:border-b [&_tbody>tr>*]:border-rule">
            <thead>
              <tr>
                <SortHeader label="Number" sortKey="number" sort={sort} onSort={handleSort} className="w-[168px]" />
                <th scope="col" className={HEAD}>{count}</th>
                <SortHeader label="Stage" sortKey="stage" sort={sort} onSort={handleSort} className="w-[186px]" />
                <SortHeader label="What’s next" name="nearest date" sortKey="next" sort={sort} onSort={handleSort} className="w-[258px]" />
                <SortHeader label="Latest update" sortKey="update" sort={sort} onSort={handleSort} className={cn('w-[230px]', UPDATE_COL)} />
                <SortHeader label="Committees" sortKey="committee" sort={sort} onSort={handleSort} className={cn('w-[200px]', COMMITTEES_COL)} />
                {showTags && <th scope="col" className={cn(HEAD, 'w-[132px]', TAGS_COL)}>Tags</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <TableRow
                  key={row.bill.id}
                  row={row}
                  showYear={showArchived}
                  showTags={showTags}
                  onOpen={() => openBill(row.bill.id)}
                  onOpenCompanion={() => row.bill.companion && openBill(row.bill.companion.id)}
                  onAct={(kind) => act(row.bill.id, kind)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <UrlBillDetailsDialog allowBoardRemoval />
    </>
  );
}
