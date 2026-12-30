'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { OrganizationDialog, type OrganizationTab } from '@/components/admin/organization-dialog';
import { UrlBillDetailsDialog } from '@/components/kanban/url-bill-details-dialog';
import { PageIntro } from '@/components/main/page-intro';
import { ScrollToTopButton } from '@/components/main/scroll-to-top-button';
import { TrackButton } from '@/components/search/track-button';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NoteCard } from '@/components/ui/note-card';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBillDialogParam } from '@/hooks/use-bill-dialog-param';
import { useCommunity } from '@/hooks/use-community';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { billStatusPhrase, billTone, spacedNumber, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { COMMUNITY_FOLLOWING, publicBoardPath, publicBoardUrl } from '@/lib/boards/board-routes';
import { boardSummary, searchCommunity, trackerCounts } from '@/lib/boards/community';
import { APPEAR, RISE_IN, riseDelay } from '@/lib/core/motion';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { featuredOrgIndex } from '@/lib/tour/page-tours';
import type { Bill, BillSearchResult } from '@/types/legislation';
import type { Community, CommunityOrg } from '@/types/tenant';
import { CopyLinkButton } from './copy-link-button';
import { FollowButton } from './follow-button';
import { OrgInitials, VisibilityPill } from './org-identity';
import { BrowseOrgsLink } from './public-board-view';

const WIDTH = 'mx-auto w-full max-w-6xl';
const CARD = 'rounded-xl border bg-paper-raised';
const HEADING = 'font-display text-lg font-bold leading-6 tracking-[-0.01em]';
const TEXT_LINK = 'rounded-sm text-sm font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
/** Bills listed for a search before asking for the rest. */
const SEARCH_LIMIT = 20;

const bills = (n: number) => `${n} ${n === 1 ? 'bill' : 'bills'}`;
const organizations = (n: number) => `${n} ${n === 1 ? 'organization' : 'organizations'}`;

function facts(bill: BillSearchResult) {
  const where = { bill_number: bill.bill_number, status: bill.bill_status, dead: bill.dead };
  return {
    number: spacedNumber(bill.bill_number),
    title: formatBillHeadline(bill) ?? bill.bill_title,
    status: billStatusPhrase(where, bill.latest_update?.statustext, new Date()),
    tone: TONE_CLASS[billTone(where)],
  };
}

function Track({ bill }: { bill: BillSearchResult }) {
  return (
    // As wide as the longer "On your board", so tracking a bill moves nothing beside it.
    <div className="flex min-w-[122px] shrink-0 justify-end">
      <TrackButton bill={bill} billId={bill.id} billNumber={bill.bill_number} initialTracked={bill.is_tracked} trackedLabel="On your board" className="max-md:h-11" />
    </div>
  );
}

/** A bill's title; pressing it opens the details over the page. */
function BillTitle({ children, onOpen, className }: { children: string; onOpen: () => void; className?: string }) {
  return (
    <button type="button" onClick={onOpen} className={cn('rounded-sm text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}>
      {children}
    </button>
  );
}

/** The purple panel. The same while the list loads or fails, so nothing under it jumps. */
function Panel({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  return (
    <PageIntro
      tone="purple"
      icon="/icons/pages/community.svg"
      title="Community"
      description="See what other organizations are tracking, and add their bills to your board."
    >
      <div className="relative mt-4 sm:ml-[92px]">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <Input
          type="text"
          role="searchbox"
          aria-label="Search bills and organizations"
          placeholder="Bill number, topic or organization"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          className={cn('h-11 bg-paper-raised pl-11 text-base text-ink sm:text-[15px]', query ? 'pr-11' : 'pr-2')}
        />
        {query && (
          <button
            type="button"
            onClick={() => onQuery('')}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-ink-muted hover:bg-paper-sunk hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </PageIntro>
  );
}

/** The viewer's own organization, in one line: what others see of it, and the way to change that. */
function OwnOrg({ mine }: { mine: NonNullable<Community['mine']> }) {
  const { activeTenant } = useAuth();
  const client = useQueryClient();
  const [tab, setTab] = useState<OrganizationTab | null>(null);
  const isAdmin = activeTenant?.orgRole === 'admin';
  const followers = mine.followerCount === 0 ? 'no followers yet' : `${mine.followerCount} ${mine.followerCount === 1 ? 'follower' : 'followers'}`;
  return (
    <section
      aria-label="Your organization"
      className={cn('mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-olive-soft px-4 py-3.5 sm:px-5', RISE_IN)}
      style={riseDelay(1)}
    >
      <OrgInitials name={mine.name} className="h-10 w-10 text-sm" />
      <div className="min-w-0 flex-[1_1_220px]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 className={cn(HEADING, 'text-[17px]')}>{mine.name}</h2>
          <VisibilityPill isPublic={mine.publicBoard} />
        </div>
        <p className="text-sm">
          Your organization. {bills(mine.billCount)}, {mine.publicBoard ? followers : 'and only members can see them'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 max-md:w-full max-md:[&>*]:flex-auto max-md:[&>*]:px-2.5 max-md:[&_svg]:hidden">
        {mine.publicBoard && <CopyLinkButton url={publicBoardUrl(mine.slug)} label="Copy link to your board" text="Copy link" className="max-md:h-11" />}
        {(mine.publicBoard || isAdmin) && (
          <Button asChild size="sm" variant="outline" className="max-md:h-11">
            <Link href={publicBoardPath(mine.slug)}>See it as others do</Link>
          </Button>
        )}
        {isAdmin && <Button size="sm" variant="outline" className="max-md:h-11" onClick={() => setTab('settings')}>Settings</Button>}
      </div>
      {isAdmin && (
        <OrganizationDialog
          tab={tab}
          onTabChange={(next) => {
            setTab(next);
            // Its name or visibility may have changed.
            if (next === null) void client.invalidateQueries({ queryKey: ['community'] });
          }}
        />
      )}
    </section>
  );
}

/** Up to three bills most organizations track: cards side by side, or one card of rows on phones. */
function TopBills({ list, counts, onOpen }: { list: BillSearchResult[]; counts: Map<string, number>; onOpen: (id: string) => void }) {
  return (
    <section className={cn('mt-7', RISE_IN)} style={riseDelay(2)}>
      <h2 className={HEADING}>Tracked by the most organizations</h2>
      <ul className="mt-3 max-md:divide-y max-md:divide-rule max-md:rounded-xl max-md:border max-md:bg-paper-raised md:grid md:auto-cols-fr md:grid-flow-col md:gap-4">
        {list.map((bill) => {
          const { number, title, status, tone } = facts(bill);
          return (
            // Phones: number, title, status and count beside Track. Wider: the first
            // row is the tinted strip, then title, description, count and Track.
            <li key={bill.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden px-4 py-3 md:grid-rows-[auto_auto_1fr_auto] md:gap-x-0 md:rounded-xl md:border md:bg-paper-raised md:p-0">
              <p className={cn('docket col-start-1 text-sm leading-5 max-md:text-ulu md:self-stretch md:py-2 md:pl-4', tone.bg, 'max-md:bg-transparent')}>{number}</p>
              <h3 className="col-start-1 font-display text-base font-bold leading-[21px] md:col-span-2 md:px-4 md:pt-3 md:text-[17px] md:leading-[22px]">
                <BillTitle onOpen={() => onOpen(bill.id)}>{title}</BillTitle>
              </h3>
              <p className={cn('col-start-1 text-sm font-bold md:col-start-2 md:row-start-1 md:self-stretch md:py-2 md:pr-4', tone.text, tone.bg, 'max-md:bg-transparent')}>{status}</p>
              <p className="text-sm max-md:hidden md:col-span-2 md:line-clamp-3 md:self-start md:px-4 md:pt-1">{bill.description}</p>
              <p className="col-start-1 text-sm text-ink-muted md:row-start-4 md:py-3 md:pl-4">{organizations(counts.get(bill.id) ?? 0)}</p>
              <div className="col-start-2 max-md:row-span-4 max-md:row-start-1 md:row-start-4 md:py-3 md:pr-4"><Track bill={bill} /></div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function BillRow({ bill, onOpen }: { bill: BillSearchResult; onOpen: (id: string) => void }) {
  const { number, title, status, tone } = facts(bill);
  return (
    <li className="flex items-center gap-x-4 gap-y-2 border-t border-rule py-2">
      <div className="min-w-0 flex-1 md:grid md:grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)] md:items-baseline md:gap-x-3.5">
        <span className="docket block text-sm text-ulu">{number}</span>
        <BillTitle onOpen={() => onOpen(bill.id)} className="text-[15px] font-bold leading-[21px]">{title}</BillTitle>
        <span className={cn('block text-sm font-semibold', tone.text)}>{status}</span>
      </div>
      <Track bill={bill} />
    </li>
  );
}

function OrgCard({ org, picks, community, onOpen, slot, featured }: {
  org: CommunityOrg;
  /** The bills to show from its board. */
  picks: BillSearchResult[];
  community: Community;
  onOpen: (id: string) => void;
  /** Its place in the page's arrival; none when the list only changes in place. */
  slot?: number;
  /** The card the Community tour points at. */
  featured?: boolean;
}) {
  const { lead, shared } = boardSummary(org, community.bills, community.compares);
  const rows = picks.length > 0;
  const board = (
    <Link href={publicBoardPath(org.slug)} className={cn(TEXT_LINK, 'inline-flex items-center max-md:min-h-11')}>
      {org.billCount > 1 && rows ? `See all ${org.billCount} bills` : 'See their board'}
      <span className="sr-only">: {org.name}</span>
    </Link>
  );
  const follow = (
    <div data-page-tour={featured ? 'featured-follow' : undefined}>
      <FollowButton org={org} following={org.isFollowing} />
    </div>
  );
  const identity = (
    <div className="flex min-w-0 items-start gap-3">
      <OrgInitials name={org.name} />
      <div className={cn('min-w-0', !org.description && 'self-center')}>
        <h3 className={HEADING}>{org.name}</h3>
        {org.description && <p className="mt-0.5 line-clamp-4 text-sm">{org.description}</p>}
      </div>
    </div>
  );
  return (
    <li
      className={cn(CARD, 'p-4 md:px-5', slot !== undefined && RISE_IN)}
      style={slot !== undefined ? riseDelay(slot) : undefined}
      data-page-tour={featured ? 'featured-org' : undefined}
    >
      {rows ? (
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
          <div>
            {identity}
            <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1">{follow}{board}</div>
          </div>
          <div className="min-w-0">
            <p className="pb-2 text-sm text-ink-muted">
              <b className="text-[15px] font-bold text-ink">{lead}</b>
              {shared && <span className="ml-2 inline-block">{shared}</span>}
            </p>
            <ul className="-mb-2">{picks.map((bill) => <BillRow key={bill.id} bill={bill} onOpen={onOpen} />)}</ul>
          </div>
        </div>
      ) : (
        <div className="grid items-center gap-x-4 gap-y-3 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_auto]">
          {identity}
          <p className={cn('text-[15px] font-bold', lead.startsWith('You') && 'text-kalo')}>{lead}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 max-md:flex-row-reverse max-md:justify-end">{board}{follow}</div>
        </div>
      )}
    </li>
  );
}

/** The list, with whichever bill is open over it. */
function useOpenBill(community: Community | undefined) {
  const { billId, open } = useBillDialogParam();
  const bill = community?.bills.find((b) => b.id === billId);
  const dialog = (
    <UrlBillDetailsDialog
      seed={bill ? ({ ...bill, current_bill_status: bill.bill_status } as unknown as Bill) : null}
      canTrack={!!bill}
      isTracked={bill?.is_tracked ?? false}
    />
  );
  return { open, dialog };
}

function ListLoading() {
  return (
    <div aria-busy="true" className="mt-7">
      <span className="sr-only" role="status">Loading organizations</span>
      <Bones>
        <Bone className="h-4 w-36" />
        <div className="mt-4 grid gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn(CARD, 'grid gap-x-8 gap-y-5 p-4 md:px-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]')}>
              <div>
                <div className="flex items-center gap-3">
                  <Bone className="h-11 w-11 rounded-full" />
                  <Bone className="h-4 w-40" />
                </div>
                <Bone className="mt-4 h-9 w-[116px] rounded-md" />
              </div>
              <div className="grid gap-5">
                <Bone className="h-4 w-56" />
                <Bone className="h-4 w-full" />
                <Bone className="h-4 w-full" />
                <Bone className="h-4 w-full" />
              </div>
            </div>
          ))}
        </div>
      </Bones>
    </div>
  );
}

function ListFailed({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <div role="alert" className={cn('mt-6', APPEAR)}>
      <NoteCard title="We couldn’t load the organizations" className="mx-auto" actions={<Button onClick={onRetry} disabled={retrying}>Try again</Button>}>
        Check your connection, then try again.
      </NoteCard>
    </div>
  );
}

export function CommunityBrowse() {
  const { community, plan, failed, retrying, retry } = useCommunity();
  const [query, setQuery] = useState('');
  const { open, dialog } = useOpenBill(community);
  const loading = useHeldLoading(!community && !failed);
  const shown = !loading && community && plan ? { community, plan } : null;

  return (
    <div className={WIDTH}>
      <Panel query={query} onQuery={setQuery} />
      {loading ? <ListLoading /> : failed ? <ListFailed onRetry={retry} retrying={retrying} /> : shown && (
        query.trim() ? (
          <SearchResults key={query.trim()} query={query} community={shown.community} plan={shown.plan} onOpen={open} onClear={() => setQuery('')} />
        ) : (
          <BrowseList {...shown} onOpen={open} />
        )
      )}
      <ScrollToTopButton label="Scroll back to top" />
      {dialog}
    </div>
  );
}

type Plan = NonNullable<ReturnType<typeof useCommunity>['plan']>;

function picksFor(community: Community, plan: Plan, tenantId: string): BillSearchResult[] {
  const ids = plan.orgs.find((o) => o.tenantId === tenantId)?.bills ?? [];
  return ids.flatMap((id) => community.bills.find((b) => b.id === id) ?? []);
}

function BrowseList({ community, plan, onOpen }: { community: Community; plan: Plan; onOpen: (id: string) => void }) {
  const orgById = new Map(community.orgs.map((o) => [o.tenantId, o]));
  const listed = plan.orgs.flatMap((o) => orgById.get(o.tenantId) ?? []);
  const empty = plan.empty.flatMap((id) => orgById.get(id) ?? []);
  const top = plan.top.flatMap((id) => community.bills.find((b) => b.id === id) ?? []);
  const featured = featuredOrgIndex(listed.map((o) => o.name));
  return (
    <>
      {community.mine && <OwnOrg mine={community.mine} />}
      {top.length > 0 && <TopBills list={top} counts={trackerCounts(community.orgs)} onOpen={onOpen} />}
      {listed.length > 0 && (
        <section className="mt-7">
          <h2 className={cn(HEADING, RISE_IN)} style={riseDelay(3)}>Organizations</h2>
          <ul className="mt-3 grid gap-3 md:gap-4">
            {listed.map((org, i) => (
              <OrgCard key={org.tenantId} org={org} picks={picksFor(community, plan, org.tenantId)} community={community} onOpen={onOpen} slot={3 + i} featured={i === featured} />
            ))}
          </ul>
        </section>
      )}
      {empty.length > 0 && (
        <p className={cn('mt-5 text-sm leading-6 text-ink-muted', RISE_IN)} style={riseDelay(6)}>
          Nothing on their boards yet:{' '}
          {empty.map((org, i) => (
            <span key={org.tenantId}>
              {i > 0 && (i === empty.length - 1 ? ' and ' : ', ')}
              <Link href={publicBoardPath(org.slug)} className={TEXT_LINK}>{org.name}</Link>
            </span>
          ))}
        </p>
      )}
      {community.orgs.length === 0 && (
        <NoteCard
          title={community.mine ? 'No other public boards yet' : 'No public boards yet'}
          className={cn('mx-auto mt-6', RISE_IN)}
          actions={<Button asChild><Link href="/find-bills">Find bills</Link></Button>}
        >
          Organizations show up here once they make their board public.
        </NoteCard>
      )}
    </>
  );
}

function SearchResults({ query, community, plan, onOpen, onClear }: {
  query: string;
  community: Community;
  plan: Plan;
  onOpen: (id: string) => void;
  onClear: () => void;
}) {
  const [all, setAll] = useState(false);
  const found = searchCommunity(community, query);
  if (!found) return null;
  const only = found.bills.length === 1 ? found.bills[0] : null;
  if (found.bills.length === 0 && found.orgs.length === 0) {
    return (
      <div className="mt-6" role="status">
        <h2 className="break-words font-display text-xl font-bold leading-[26px]">Nothing here matches &ldquo;{query.trim()}&rdquo;</h2>
        <p className="mb-4 mt-1 text-[15px] leading-[23px]">No organization with a public board tracks it. Find Bills searches every bill.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href={`/find-bills?q=${encodeURIComponent(query.trim())}`}>Search Find Bills</Link></Button>
          <Button variant="outline" onClick={onClear}>Clear search</Button>
        </div>
      </div>
    );
  }
  return (
    <>
      {found.bills.length > 0 && (
        <section className="mt-5">
          <h2 className="text-sm font-normal" role="status">
            <b className="font-bold">{bills(found.bills.length)}</b>
            {only && `, tracked by ${organizations(only.orgs.length)}`}
          </h2>
          <ul className="mt-3 grid gap-3">
            {found.bills.slice(0, all ? undefined : SEARCH_LIMIT).map(({ bill, orgs }) => (
              <FoundBill key={bill.id} bill={bill} orgs={orgs} community={community} onOpen={onOpen} listOrgs={!!only} />
            ))}
          </ul>
          {!all && found.bills.length > SEARCH_LIMIT && (
            <Button variant="outline" className="mt-3" onClick={() => setAll(true)}>Show all {bills(found.bills.length)}</Button>
          )}
        </section>
      )}
      {found.orgs.length > 0 && (
        <section className="mt-7">
          <h2 className={HEADING}>Organizations</h2>
          <ul className="mt-3 grid gap-3 md:gap-4">
            {found.orgs.map((org) => (
              <OrgCard key={org.tenantId} org={org} picks={picksFor(community, plan, org.tenantId)} community={community} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** A bill someone searched for, and who tracks it: in full for the only one found, else by name. */
function FoundBill({ bill, orgs, community, onOpen, listOrgs }: {
  bill: BillSearchResult;
  orgs: CommunityOrg[];
  community: Community;
  onOpen: (id: string) => void;
  listOrgs: boolean;
}) {
  const { number, title, status, tone } = facts(bill);
  return (
    <li className={cn(CARD, 'overflow-hidden')}>
      <div className="grid md:grid-cols-[200px_minmax(0,1fr)_auto]">
        <div className={cn('px-4 py-3', tone.bg)}>
          <p className="docket text-[15px] leading-5">
            {number}
            {bill.drafts && <span className="ml-1.5 text-[13px] tracking-normal">{bill.drafts}</span>}
          </p>
          <p className={cn('mt-0.5 text-sm font-bold', tone.text)}>{status}</p>
        </div>
        <div className="min-w-0 px-4 py-3">
          <h3 className="font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]">
            <BillTitle onOpen={() => onOpen(bill.id)}>{title}</BillTitle>
          </h3>
          <p className="mt-1 line-clamp-2 text-sm">{bill.description}</p>
          {!listOrgs && (
            <p className="mt-1 text-sm text-ink-muted">
              Tracked by{' '}
              {orgs.map((org, i) => (
                <span key={org.tenantId}>
                  {i > 0 && (i === orgs.length - 1 ? ' and ' : ', ')}
                  <Link href={publicBoardPath(org.slug)} className={TEXT_LINK}>{org.name}</Link>
                </span>
              ))}
            </p>
          )}
        </div>
        <div className="px-4 pb-3 md:pt-3"><Track bill={bill} /></div>
      </div>
      {listOrgs && (
        <ul>
          {orgs.map((org) => (
            <li key={org.tenantId} className="flex items-center gap-3 border-t border-rule px-4 py-3">
              <OrgInitials name={org.name} className="h-9 w-9 text-sm" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold leading-5">{org.name}</p>
                <p className="text-sm text-ink-muted">{boardSummary(org, community.bills, community.compares).lead}</p>
              </div>
              <Link href={publicBoardPath(org.slug)} className={cn(TEXT_LINK, 'inline-flex shrink-0 items-center max-md:min-h-11')}>
                See their board<span className="sr-only">: {org.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** The organizations the viewer follows, as the same cards. */
export function CommunityFollowing() {
  const { community, plan, followedOnArrival, failed, retrying, retry } = useCommunity();
  const { open, dialog } = useOpenBill(community);
  const loading = useHeldLoading(!community && !failed);
  const router = useRouter();

  // Each followed board used to open here as ?org=<id>: send those links to the board's own page.
  const oldOrg = useSearchParams().get('org');
  useEffect(() => {
    if (!oldOrg || !community) return;
    const org = community.mine?.tenantId === oldOrg ? community.mine : community.orgs.find((o) => o.tenantId === oldOrg);
    router.replace(org ? publicBoardPath(org.slug) : COMMUNITY_FOLLOWING);
  }, [oldOrg, community, router]);

  const orgs = plan && community
    ? [...plan.orgs.map((o) => o.tenantId), ...plan.empty]
        .filter((id) => followedOnArrival.includes(id))
        .flatMap((id) => community.orgs.find((o) => o.tenantId === id) ?? [])
    : [];
  const following = community?.orgs.filter((o) => o.isFollowing).length ?? 0;

  return (
    <div className={cn(WIDTH, 'pt-2')}>
      <h1 className={cn('font-display text-[26px] font-bold leading-[30px] tracking-[-0.025em]', RISE_IN)}>Following</h1>
      {loading || oldOrg ? <ListLoading /> : failed ? <ListFailed onRetry={retry} retrying={retrying} /> : community && plan && (
        orgs.length === 0 ? (
          <NoteCard title="You don’t follow anyone yet" className={cn('mx-auto mt-6', RISE_IN)} actions={<BrowseOrgsLink />}>
            Follow an organization to keep its bills one tap away.
          </NoteCard>
        ) : (
          <>
            <p className="mt-1 text-sm" aria-live="polite">{organizations(following)}</p>
            <ul className="mt-4 grid gap-3 md:gap-4">
              {orgs.map((org, i) => (
                <OrgCard key={org.tenantId} org={org} picks={picksFor(community, plan, org.tenantId)} community={community} onOpen={open} slot={1 + i} />
              ))}
            </ul>
          </>
        )
      )}
      {dialog}
    </div>
  );
}
