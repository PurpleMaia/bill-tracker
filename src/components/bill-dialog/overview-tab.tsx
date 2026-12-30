'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GitCompare, Mail, PenLine } from 'lucide-react';
import { LoginLink } from '@/components/auth/login-link';
import { PositionPicker } from '@/components/bills/position-picker';
import { StageTrack } from '@/components/kanban/stage-track';
import { CheckForUpdates } from '@/components/scraper/scrape-updates-button';
import { TrackButton } from '@/components/search/track-button';
import { TagChip } from '@/components/tags/tag-chip';
import { TagSelector } from '@/components/tags/tag-selector';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { publicBoardPath } from '@/lib/boards/board-routes';
import { billTone, type LeadSentence } from '@/lib/bills/bill-status-line';
import { safeReturnPath } from '@/lib/auth/return-path';
import { billActionHref, stripBillParam } from '@/lib/bills/bill-dialog-url';
import { trackTarget } from '@/lib/bills/track-target';
import { plainNumber } from '@/lib/bills/companions';
import type { TodoItem } from '@/lib/bills/what-to-do';
import { APPEAR } from '@/lib/core/motion';
import { cn, parseLocalDate } from '@/lib/core/utils';
import { committeePlainName, parseCommitteeCodes } from '@/lib/testimony/committees';
import { groupConfereesByRole, type ParsedConferee } from '@/lib/testimony/conferees';
import type { DocumentTimeline } from '@/lib/versions/document-timeline';
import type { Bill, BillDetails, StatusUpdate } from '@/types/legislation';
import type { TestimonyPosition } from '@/types/testimony';
import { LINK, PANEL, SectionTitle, shortDay, Timeline, TimelineItem } from './parts';

const SECTION_GAP = 'mt-10';
const CHAMBER: Record<string, string> = { H: 'House', S: 'Senate' };

export interface OverviewTabProps {
  bill: Bill;
  /** Null until the bill's details arrive. */
  details: BillDetails | null;
  loading: boolean;
  where: LeadSentence;
  /** Extra sentence under the progress bar (e.g. how a stopped bill can return). */
  whereNote: string | null;
  /** Where the viewer stands on it; null until they say. */
  position: TestimonyPosition | null;
  onPosition: (position: TestimonyPosition | null) => void;
  /** There is still something to be for or against. */
  canTakeSide: boolean;
  todo: TodoItem[];
  /** Said under the steps, or instead of them when there are none. */
  todoNote: string | null;
  contactLabel: string;
  signedIn: boolean;
  /** Leaving for another page: buttons wait. */
  busy: boolean;
  companionTracked: boolean;
  conferees: ParsedConferee[];
  documents: DocumentTimeline;
  /** Whose tags to show: this org's picker, the shown board's badges, or none. */
  tags: 'picker' | 'badges' | 'none';
  showTrackers: boolean;
  onAction: (action: 'testimony' | 'contact') => void;
  onOpenDocument: (id: string) => void;
  onOpenCompanion: () => void;
  onRefresh: React.ComponentProps<typeof CheckForUpdates>['onRefresh'];
}

export function OverviewTab(props: OverviewTabProps) {
  const { bill, details, loading, where, whereNote, documents, signedIn, position, canTakeSide, onOpenDocument, onRefresh } = props;
  const draft = documents.entries.find((e) => e.kind === 'draft');
  const report = documents.entries.find((e) => e.kind === 'report') ?? documents.other[0];
  const text = details?.description || bill.description;

  return (
    <div className="md:grid md:h-full md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className={cn(PANEL, 'md:overflow-y-auto')} aria-busy={loading || undefined}>
        {text && (
          <section>
            <SectionTitle>What this bill does</SectionTitle>
            <p className="max-w-[68ch] text-[15px] leading-[23px]">{text}</p>
          </section>
        )}

        <section className={cn(text && SECTION_GAP)}>
          <SectionTitle>Where it is</SectionTitle>
          <div data-bill-tour="stage">
            <StageTrack tone={billTone({ status: bill.current_bill_status, dead: bill.dead, companion: bill.companion })} status={bill.current_bill_status} dead={bill.dead} />
          </div>
          {loading ? (
            <Bones className="mt-3">
              <Bone className="my-1.5 h-3 w-72 max-w-full" />
            </Bones>
          ) : (
            (where.lead || where.rest) && (
              <p data-bill-tour="standing" className={cn('mt-3 max-w-[68ch] text-[15px] leading-[23px]', APPEAR)}>
                {where.lead && <b className="font-bold">{where.lead}</b>}
                {where.rest}
                {whereNote && ` ${whereNote}`}
              </p>
            )
          )}
        </section>

        {signedIn && (canTakeSide || position) && <WhereYouStand {...props} />}

        <section className={SECTION_GAP} data-bill-tour="actions">
          <SectionTitle>What to do</SectionTitle>
          {loading ? <TodoSkeleton /> : <WhatToDo {...props} />}
        </section>

        {loading ? (
          <Bones className={SECTION_GAP}>
            <Bone className="h-[100px] rounded-lg bg-paper-sunk" />
          </Bones>
        ) : (
          <section
            data-bill-tour="version"
            aria-label="Latest documents"
            className={cn(
              SECTION_GAP,
              'grid grid-cols-2 gap-1 overflow-hidden rounded-lg [&>div]:bg-paper-sunk [&>div]:p-4',
              APPEAR,
            )}
          >
            <div>
              <h4 className="text-[13px] leading-[18px] text-ink-muted">Latest version</h4>
              {draft?.kind === 'draft' ? (
                <>
                  <DocumentLink onClick={() => onOpenDocument(draft.id)}>{draft.name}</DocumentLink>
                  <p className="docket break-all">{draft.code}</p>
                </>
              ) : (
                <p className="mt-0.5 text-sm">No draft is on file yet.</p>
              )}
            </div>
            <div>
              <h4 className="text-[13px] leading-[18px] text-ink-muted">Latest report</h4>
              {report?.kind === 'report' ? (
                <>
                  <DocumentLink onClick={() => onOpenDocument(report.id)}>
                    {report.name.replace(/^(?:House|Senate) (?=.* report$)/, '')}
                  </DocumentLink>
                  <p className="flex flex-wrap gap-x-2 text-[13px] leading-[18px] text-ink-muted">
                    <span className="docket text-ink">{report.code}</span>
                    {shortDay(report.released) && <span>Released {shortDay(report.released)}</span>}
                  </p>
                </>
              ) : (
                <p className="mt-0.5 text-sm">
                  {bill.dead || (draft?.kind === 'draft' && draft.previousId)
                    ? 'None on file.'
                    : 'None yet. A committee writes one after its hearing.'}
                </p>
              )}
            </div>
          </section>
        )}

        {!loading && <BillFacts {...props} />}
      </div>

      <section data-bill-tour="updates" className={cn(PANEL, 'bg-paper-sunk md:overflow-y-auto')} aria-busy={loading || undefined}>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <SectionTitle className="mb-0">History</SectionTitle>
          {signedIn && details && (
            <CheckForUpdates bill={bill} onRefresh={onRefresh} className={cn(LINK, 'text-sm')} />
          )}
        </div>
        {loading ? <HistorySkeleton /> : <History updates={details?.updates ?? []} />}
      </section>
    </div>
  );
}

function DocumentLink(props: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className={cn(LINK, 'mb-2 mt-0.5 block text-left font-display text-base font-bold leading-[22px]')}
      {...props}
    />
  );
}

/** The viewer's own answer, which the letters and testimony start from. */
function WhereYouStand({ loading, position, onPosition }: OverviewTabProps) {
  return (
    <section className={SECTION_GAP}>
      <SectionTitle>Where you stand</SectionTitle>
      {loading ? (
        <Bones>
          <Bone className="h-10 w-full rounded-md sm:w-[360px] md:h-9" />
          <Bone className="mb-[3px] mt-[11px] h-3 w-64 max-w-full" />
        </Bones>
      ) : (
        <div className={APPEAR}>
          <PositionPicker value={position} onChange={onPosition} />
          <p className="mt-2 text-[13px] leading-[18px] text-ink-muted">
            Your messages and testimony start from this. Only you can see it.
            {position && (
              <>
                {' '}
                <button type="button" className={LINK} onClick={() => onPosition(null)}>Clear</button>
              </>
            )}
          </p>
        </div>
      )}
    </section>
  );
}

function WhatToDo({
  bill,
  todo,
  todoNote,
  contactLabel,
  signedIn,
  busy,
  companionTracked,
  documents,
  onAction,
  onOpenDocument,
  onOpenCompanion,
}: OverviewTabProps) {
  const current = documents.entries.find((e) => e.kind === 'draft');

  // Reading a draft is never urgent, and neither is testimony your team has
  // already sent: when one of those comes first, nothing is highlighted.
  // The first step is Salmon, and filled only when it is due within two days.
  const leads = todo.length > 0 && todo[0].kind !== 'compare' && !todo[0].quiet;
  const button = (item: TodoItem, first: boolean) => {
    const look = {
      variant: first ? (item.soon ? 'act' : 'act-outline') : 'outline',
      size: first && item.soon ? 'default' : 'xs',
      className: first && item.soon ? undefined : 'px-3 text-sm',
    } as const;
    if (item.kind === 'compare') {
      return (
        <Button {...look} onClick={() => current && onOpenDocument(current.id)}>
          <GitCompare aria-hidden="true" />
          Compare drafts
        </Button>
      );
    }
    if (item.kind === 'companion') {
      const companion = bill.companion!;
      const number = plainNumber(companion.bill_number);
      return companion.enacted || companionTracked ? (
        <Button {...look} onClick={onOpenCompanion}>
          Open {number}
        </Button>
      ) : (
        <TrackButton
          billId={companion.id}
          billNumber={companion.bill_number}
          label={`Track ${number}`}
          variant={look.variant}
          size={look.size}
        />
      );
    }
    const action = item.kind;
    const label = action === 'testimony' ? item.label ?? 'Write testimony' : contactLabel;
    const Icon = action === 'testimony' ? PenLine : Mail;
    return signedIn ? (
      <Button {...look} disabled={busy} onClick={() => onAction(action)}>
        <Icon aria-hidden="true" />
        {label}
      </Button>
    ) : (
      <Button {...look} asChild>
        <LoginLink
          // Without the way back when a long search would make it too long to carry.
          next={safeReturnPath(
            billActionHref(bill.id, action, stripBillParam(window.location.pathname + window.location.search)),
            billActionHref(bill.id, action),
          )}
          intent={{ kind: action, bill: trackTarget(bill) }}
        >
          <Icon aria-hidden="true" />
          {label}
        </LoginLink>
      </Button>
    );
  };

  return (
    <div className={APPEAR}>
      {todo.length > 0 && (
        <ol>
          {todo.map((item, i) => {
            const lead = leads && i === 0 && !!item.soon;
            return (
            <li
              key={`${item.kind}-${item.title}`}
              className={cn(
                'grid grid-cols-[28px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[28px_minmax(0,1fr)_auto]',
                lead ? 'rounded-lg bg-sand p-4' : 'px-4 py-3',
                i > (todo[0].soon && leads ? 1 : 0) && 'border-t border-rule',
              )}
            >
              <span
                aria-hidden="true"
                className={cn('text-center font-display text-2xl font-extrabold leading-7', lead ? 'text-alaea' : 'text-ink-muted')}
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <h4 className={cn('font-bold', lead ? 'font-display text-base leading-[22px]' : 'text-sm')}>{item.title}</h4>
                {item.detail && (
                  <p className={cn('text-sm', item.due ? 'font-semibold text-alaea-800' : lead ? 'text-ink' : 'text-[13px] leading-[18px] text-ink-muted')}>
                    {item.detail}
                  </p>
                )}
              </div>
              <div className="col-start-2 justify-self-start sm:col-start-3">{button(item, leads && i === 0)}</div>
            </li>
            );
          })}
        </ol>
      )}
      {todoNote && <p className={cn('text-[15px] leading-[23px]', todo.length > 0 && 'mt-3 text-ink-muted')}>{todoNote}</p>}
    </div>
  );
}

/** Who wrote it, who it goes to, and the team's own labels. */
function BillFacts({ bill, details, conferees, tags, showTrackers }: OverviewTabProps) {
  const committeeNames = useCommitteeNames();
  const codes = parseCommitteeCodes(details?.committee_assignment ?? bill.committee_assignment ?? null);
  return (
    <section className={cn(SECTION_GAP, APPEAR)}>
      <SectionTitle>More about this bill</SectionTitle>
      <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[128px_minmax(0,1fr)] [&_dt]:text-ink-muted max-sm:[&_dt:not(:first-child)]:mt-1 max-sm:[&_dt]:-mb-2">
        {details?.introducer && (
          <>
            <dt>Introduced by</dt>
            <dd data-bill-tour="introducers">{details.introducer}</dd>
          </>
        )}
        <dt>Committees</dt>
        <dd data-bill-tour="committees">
          {codes.length === 0
            ? 'Not sent to a committee yet'
            : codes
                .map((code) => {
                  const name = committeePlainName(code, committeeNames);
                  return name === code ? code : `${name} (${code})`;
                })
                .join(', ')}
        </dd>
        {groupConfereesByRole(conferees).map((group) => (
          <div key={group.role} className="contents">
            <dt>{group.role === 'Conferee' ? group.label : `Conference ${group.label.toLowerCase()}`}</dt>
            <dd>{group.members.map((c) => `${c.chamber === 'House' ? 'Rep.' : 'Sen.'} ${c.surname}`).join(', ')}</dd>
          </div>
        ))}
        {tags === 'picker' && (
          <>
            <dt>Tags</dt>
            <dd><TagSelector billId={bill.id} /></dd>
          </>
        )}
        {tags === 'badges' && bill.tags && bill.tags.length > 0 && (
          <>
            <dt>Tags</dt>
            <dd className="flex flex-wrap gap-2">
              {bill.tags.map((tag) => (
                <TagChip key={tag.id} tag={tag} />
              ))}
            </dd>
          </>
        )}
        {showTrackers && (
          <>
            <dt>Tracked by</dt>
            <dd>
              {bill.tracked_by?.length
                ? bill.tracked_by.map((t) => t.username || t.email || 'Unknown').join(', ')
                : 'No one yet'}
            </dd>
          </>
        )}
        <OtherBoards boards={details?.public_boards ?? []} />
      </dl>
    </section>
  );
}

/** The public boards this bill is on, besides the viewer's own organization's and the one being viewed. */
function OtherBoards({ boards }: { boards: NonNullable<BillDetails['public_boards']> }) {
  const { memberships } = useAuth();
  const pathname = usePathname();
  const others = boards.filter(
    (b) => !memberships.some((m) => m.slug === b.slug) && publicBoardPath(b.slug) !== pathname,
  );
  if (others.length === 0) return null;
  return (
    <>
      <dt>Also tracked by</dt>
      <dd>
        {others.map((b, i) => (
          <Fragment key={b.slug}>
            {i > 0 && (i === others.length - 1 ? ' and ' : ', ')}
            <Link href={publicBoardPath(b.slug)} className="font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2">
              {b.name}
            </Link>
          </Fragment>
        ))}
      </dd>
    </>
  );
}

function History({ updates }: { updates: StatusUpdate[] }) {
  if (updates.length === 0) return <p className="text-[15px] leading-[23px]">Nothing has been recorded yet.</p>;
  return (
    <Timeline className={APPEAR}>
      {updates.map((update, i) => {
        const chamber = CHAMBER[update.chamber?.trim().charAt(0).toUpperCase()];
        return (
          <TimelineItem key={update.id || i} className="break-words text-[15px] leading-[23px]">
            <p>
              <b className="font-bold">
                {parseLocalDate(update.date)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </b>
              {chamber && ` in the ${chamber}`}
            </p>
            <p>{update.statustext}</p>
          </TimelineItem>
        );
      })}
    </Timeline>
  );
}

function TodoSkeleton() {
  return (
    <Bones>
      {[0, 1, 2].map((i) => (
        <div key={i} className={cn('flex items-center gap-3 px-4 py-3', i > 0 && 'border-t border-rule')}>
          <Bone className="h-6 w-7" />
          <div className="flex-1">
            <Bone className="my-1 h-3 w-2/3" />
            <Bone className="my-2 h-3 w-1/2" />
          </div>
          <Bone className="hidden h-8 w-32 sm:block" />
        </div>
      ))}
    </Bones>
  );
}

function HistorySkeleton() {
  return (
    <Bones>
      <Timeline>
        {[2, 3, 1, 1].map((lines, i) => (
          <TimelineItem key={i}>
            <Bone className="my-1.5 h-3 w-40" />
            {Array.from({ length: lines }, (_, j) => (
              <Bone key={j} className="my-[11px] h-3 w-11/12" />
            ))}
          </TimelineItem>
        ))}
      </Timeline>
    </Bones>
  );
}
