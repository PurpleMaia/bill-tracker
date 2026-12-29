'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { PageIntro } from '@/components/main/page-intro';
import { ScrollToTopButton } from '@/components/main/scroll-to-top-button';
import { ActionRow, EmptyNote, RowBones, RowGroup, TakeActionLogin, type RowBill } from '@/components/take-action/action-list';
import { HowItWorks } from '@/components/take-action/how-it-works';
import { ListBar } from '@/components/take-action/list-bar';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { useFirstArrival } from '@/hooks/use-first-arrival';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { useTestimonyOpportunities } from '@/hooks/use-testimony-opportunities';
import { spellOutCountdown } from '@/lib/bills/card-facts';
import { testimonyButtonLabel } from '@/lib/bills/next-step';
import { formatNames, trackedByTeammates } from '@/lib/bills/team-activity';
import { APPEAR, RISE_IN, riseDelay } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { data } from '@/lib/data-client';
import { FROM_TESTIMONY, TESTIMONY_FILTER_HREFS } from '@/lib/take-action/routes';
import { committeeFullName } from '@/lib/testimony/committees';
import { parseHearingCommittee } from '@/lib/testimony/hearing-highlights';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import {
  byDraftUrgency,
  byHearing,
  byNextDeadline,
  draftRow,
  prospectRow,
  type DraftRow,
  type HearingTiming,
  type ProspectRow,
} from '@/lib/testimony/testimony-rows';
import type { TestimonyListItem, TestimonyPosition } from '@/types/testimony';
import { NewTestimonyButton } from './new-testimony-dialog';
import { TestimonyHelp } from './testimony-help';
import { TestimonyRowMenu } from './testimony-row-menu';

export type TestimoniesFilter = 'toWrite' | 'drafts' | 'submitted';

const writerHref = (item: TestimonyListItem) => `/bills/${item.billId}/testimony?from=${FROM_TESTIMONY}&t=${item.id}`;

export function TestimoniesView({ filter: routeFilter }: { filter: TestimoniesFilter }) {
  const { user, activeTenant, loading: authLoading } = useAuth();
  const tenantId = activeTenant?.tenantId ?? null;

  // Filters switch the list in place. The URL follows, so a refresh or a shared
  // link lands on the same one, without a history entry for each press.
  const [filter, setFilter] = useState<TestimoniesFilter>(routeFilter);
  const selectFilter = (next: TestimoniesFilter) => {
    setFilter(next);
    window.history.replaceState(null, '', TESTIMONY_FILTER_HREFS[next]);
  };
  // A minute clock, so time left stays true while the page sits open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const { prospects, ready, testimonies } = useTestimonyOpportunities(now);
  const { items, error, refetch, removeItem } = testimonies;
  // The whole org's, or only the viewer's: the same choice as on the board.
  const forOrg = useBills().viewMode === 'all-bills';
  const team = useTeamTestimonies(user?.id ?? null, tenantId);

  const { hearingSet, waiting, drafts, submitted } = useMemo(() => {
    const everyone = [...(items ?? []), ...(forOrg ? team.items ?? [] : [])];
    const drafts = everyone.filter((t) => t.submittedAt === null).map((t) => draftRow(t, now)).sort(byDraftUrgency);
    const toStart = prospects.map((p) => prospectRow(p, now)).filter((p): p is ProspectRow => p !== null);
    return {
      drafts,
      submitted: everyone
        .filter((t) => t.submittedAt !== null)
        .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? '')),
      // A draft of yours still has to be finished in time, so it belongs with the bills to write for.
      hearingSet: [
        ...toStart.filter((p) => p.item.scheduled),
        ...drafts.filter((d) => d.item.mine && !d.closed && d.hearingAt),
      ].sort(byHearing),
      waiting: toStart.filter((p) => !p.item.scheduled).sort(byNextDeadline),
    };
  }, [items, team.items, forOrg, prospects, now]);

  const teamPending = forOrg && team.items === null && !team.error;
  const pending = useHeldLoading(authLoading || (!!user && !error && (!ready || teamPending)));

  // The list rises in with the page once; after that, filters only fade it.
  const listKey = `${filter} ${forOrg}`;
  const arriving = useFirstArrival(pending ? null : listKey);

  if (!authLoading && !user) {
    return (
      <TakeActionLogin title="Log in to write testimony">
        You’ll see which of your bills have hearings coming up, and keep your drafts in one place.
      </TakeActionLogin>
    );
  }

  const count = (n: number) => (pending || error ? undefined : n);
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 md:py-8">
      <PageIntro
        tone="blue"
        icon="/icons/pages/take-action.svg"
        title="Write testimony"
        description={
          <>
            Tell a committee what you think before it votes.{' '}
            <HowItWorks title="How testimony works" description="You write it here and send it on the Capitol’s site.">
              <TestimonyHelp />
            </HowItWorks>
          </>
        }
      />
      <ListBar by={filter === 'toWrite' ? 'tracked' : 'written'}>
        <div data-page-tour="testimony-pills" className="w-full sm:w-auto">
          <Choice
            label="Show"
            value={filter}
            onChange={selectFilter}
            className="w-full sm:w-auto"
            options={[
              { value: 'toWrite', label: 'To write', tone: 'due', count: count(hearingSet.length + waiting.length) },
              { value: 'drafts', label: 'Drafts', tone: 'started', count: count(drafts.length) },
              { value: 'submitted', label: 'Submitted', tone: 'good', count: count(submitted.length) },
            ]}
          />
        </div>
        {/* On phones the rows themselves are the way in. */}
        <span className="hidden sm:block"><NewTestimonyButton /></span>
      </ListBar>

      {pending ? (
        <RowBones />
      ) : error ? (
        <EmptyNote title="Your testimony didn’t load" action={<Button variant="outline" onClick={refetch}>Try again</Button>}>
          Check your connection and try again.
        </EmptyNote>
      ) : (
        <div key={listKey} className={cn('space-y-8', arriving ? RISE_IN : APPEAR)} style={arriving ? riseDelay(2) : undefined}>
          {filter !== 'toWrite' && forOrg && team.error && (
            <p className="text-sm">
              Your organization’s testimony didn’t load, so this shows only yours.{' '}
              <Button variant="link" className="h-auto p-0" onClick={team.refetch}>Try again</Button>
            </p>
          )}
          {filter === 'toWrite' && (
            <ToWriteList hearingSet={hearingSet} waiting={waiting} />
          )}
          {filter === 'drafts' && (
            drafts.length === 0 ? (
              <EmptyNote title="No drafts yet" action={<Button variant="outline" onClick={() => selectFilter('toWrite')}>See bills to write for</Button>}>
                {forOrg ? 'Drafts you or your organization start show up here.' : 'Drafts you start show up here.'}
              </EmptyNote>
            ) : (
              <ul className="space-y-2.5">
                {drafts.map((row) => <DraftItem key={row.item.id} row={row} onDeleted={removeItem} tenantId={tenantId} />)}
              </ul>
            )
          )}
          {filter === 'submitted' && (
            submitted.length === 0 ? (
              <EmptyNote title="Nothing submitted yet" action={drafts.length > 0 && <Button variant="outline" onClick={() => selectFilter('drafts')}>See drafts</Button>}>
                After you send testimony on the Capitol’s site, mark it as submitted and it shows up here.
              </EmptyNote>
            ) : (
              <ul className="space-y-2.5">
                {submitted.map((item) => (
                  <ActionRow
                    key={item.id}
                    bill={testimonyBill(item)}
                    action={{ href: writerHref(item), label: 'Read it', variant: 'outline' }}
                    menu={<TestimonyRowMenu item={item} showRound={hasSiblings(item, submitted)} onDeleted={removeItem} tenantId={tenantId} />}
                  >
                    <Excerpt text={item.excerpt} />
                    <Facts>
                      <b className="text-kalo">
                        {item.mine ? 'You' : item.writtenBy} submitted it{item.submittedAt && ` on ${shortDate(item.submittedAt)}`}
                      </b>
                      <Position position={item.position} />
                      {hasSiblings(item, submitted) && <span>For {item.label}</span>}
                    </Facts>
                  </ActionRow>
                ))}
              </ul>
            )
          )}
        </div>
      )}
      <ScrollToTopButton label="Scroll back to top" />
    </div>
  );
}

function ToWriteList({ hearingSet, waiting }: { hearingSet: (ProspectRow | DraftRow)[]; waiting: ProspectRow[] }) {
  if (hearingSet.length + waiting.length === 0) {
    return (
      <EmptyNote title="Nothing to write right now" action={<Button asChild variant="outline"><Link href="/find-bills">Find bills to track</Link></Button>}>
        Bills you track show up here while a committee can still hear them.
      </EmptyNote>
    );
  }
  return (
    <>
      {hearingSet.length > 0 && (
        <RowGroup title="Hearing set" count={hearingSet.length}>
          {hearingSet.map((row) =>
            'nextDeadline' in row ? (
              <ProspectItem key={row.item.billId} row={row} />
            ) : (
              <ActionRow
                key={row.item.id}
                bill={testimonyBill(row.item)}
                action={{ href: writerHref(row.item), label: 'Finish your draft', variant: row.urgent ? 'act' : 'act-outline' }}
              >
                <Excerpt text={row.item.excerpt} />
                <HearingFacts row={row} latestStatusText={row.item.latestStatusText} />
              </ActionRow>
            ),
          )}
        </RowGroup>
      )}
      {waiting.length > 0 && (
        <RowGroup title="Waiting for a hearing" count={waiting.length} note="You can start early. A bill moves up once its hearing is set.">
          {waiting.map((row) => <ProspectItem key={row.item.billId} row={row} />)}
        </RowGroup>
      )}
    </>
  );
}

function ProspectItem({ row }: { row: ProspectRow }) {
  const { item, urgent, nextDeadline } = row;
  const { user } = useAuth();
  const { teamTestimony } = useBills();
  const trackedBy = trackedByTeammates(item.trackedBy, user?.id);
  // A teammate has sent theirs for this hearing: another is welcome, but nothing is late.
  const testified = item.scheduled ? teamTestimony[item.billId]?.submittedBy ?? [] : [];
  return (
    <ActionRow
      bill={{
        number: item.billNumber,
        title: item.billTitle,
        nickname: item.nickname,
        status: item.billStatus,
        dead: false,
        latestStatusText: item.latestStatusText,
      }}
      action={{
        href: `/bills/${item.billId}/testimony?from=${FROM_TESTIMONY}&round=current`,
        label: item.scheduled ? testimonyButtonLabel({ teamDone: testified.length > 0 }) : 'Start early',
        variant: !item.scheduled || testified.length > 0 ? 'outline' : urgent ? 'act' : 'act-outline',
      }}
    >
      <Excerpt text={item.description ?? ''} />
      {testified.length > 0 && <p className="font-bold text-kalo">{formatNames(testified, 2)} testified for your team</p>}
      {item.scheduled ? (
        <HearingFacts row={testified.length > 0 ? { ...row, countdown: null } : row} latestStatusText={item.latestStatusText} />
      ) : (
        nextDeadline && <p>Needs a hearing by <b>{shortDate(`${nextDeadline.date}T00:00:00`)}</b></p>
      )}
      {trackedBy && <p className="text-muted-foreground">Tracked by {trackedBy}</p>}
    </ActionRow>
  );
}

function DraftItem({ row, onDeleted, tenantId }: { row: DraftRow; onDeleted: (id: string) => void; tenantId: string | null }) {
  const { item, closed, closedNote, urgent } = row;
  return (
    <ActionRow
      bill={testimonyBill(item)}
      action={{
        href: writerHref(item),
        label: closed || !item.canEdit ? 'Read it' : item.mine ? 'Finish your draft' : 'Open the draft',
        variant: closed || !item.mine ? 'outline' : urgent ? 'act' : 'act-outline',
      }}
      menu={<TestimonyRowMenu item={item} showRound={false} onDeleted={onDeleted} tenantId={tenantId} />}
    >
      <Excerpt text={item.excerpt} />
      {closedNote && <p>{closedNote}</p>}
      {!closed && row.hearingAt && <HearingFacts row={row} latestStatusText={item.latestStatusText} />}
      <Facts>
        <span>
          {!item.mine && <b>{item.writtenBy} is writing this. </b>}
          {item.updatedAt && `Edited ${shortDate(item.updatedAt)}`}
        </span>
        <Position position={item.position} />
      </Facts>
    </ActionRow>
  );
}

function Facts({ children }: { children: ReactNode }) {
  return <p className="flex flex-wrap gap-x-4 gap-y-0.5">{children}</p>;
}

function Excerpt({ text }: { text: string }) {
  return text ? <p className="line-clamp-2 text-muted-foreground md:line-clamp-1">{text}</p> : null;
}

/** When to send it, and who hears it. The day is already in the row's first column. */
function HearingFacts({ row, latestStatusText }: { row: HearingTiming; latestStatusText: string | null }) {
  const names = useCommitteeNames();
  const code = parseHearingCommittee(latestStatusText);
  const committee = code ? committeeFullName(code, names) : 'The committee';
  if (!row.hearingAt) return <p>{committee} hasn’t posted a time yet.</p>;
  const countdown = row.countdown && spellOutCountdown(row.countdown);
  return (
    <Facts>
      {countdown && <b className={cn(row.urgent && 'text-alaea')}>{countdown.charAt(0).toUpperCase() + countdown.slice(1)}</b>}
      <span>{committee} at {HEARING_TIME.format(row.hearingAt)}</span>
    </Facts>
  );
}

const POSITIONS: Record<TestimonyPosition, { label: string; className: string }> = {
  support: { label: 'Support', className: 'text-kalo' },
  oppose: { label: 'Oppose', className: 'text-lehua' },
  support_with_amendments: { label: 'Support with changes', className: 'text-kalo' },
  comments: { label: 'Comments', className: 'text-ulu' },
};

/** Nothing for a draft whose writer hasn't chosen yet. */
function Position({ position }: { position: TestimonyPosition | null }) {
  if (!position) return null;
  const { label, className } = POSITIONS[position];
  return <b className={className}>{label}</b>;
}

function testimonyBill(item: TestimonyListItem): RowBill {
  return {
    number: item.billNumber,
    title: item.billTitle,
    nickname: item.nickname,
    status: item.billStatus,
    dead: item.dead,
    latestStatusText: item.latestStatusText,
  };
}

/** The same person wrote more than one for this bill, so each row has to say which hearing it was for. */
function hasSiblings(item: TestimonyListItem, all: TestimonyListItem[]): boolean {
  return all.some((t) => t.id !== item.id && t.billId === item.billId && t.authorId === item.authorId);
}

const HEARING_TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE });

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Testimony by the active org's other members, loaded again when the user or org changes. */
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
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load');
      });
    return () => {
      cancelled = true;
    };
  }, [userId, tenantId, attempt]);
  return { items, error, refetch: () => setAttempt((n) => n + 1) };
}
