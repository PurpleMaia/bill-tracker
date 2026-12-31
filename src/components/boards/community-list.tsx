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
import { useListPlace } from '@/hooks/use-list-place';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { billStatusPhrase, billTone, spacedNumber, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { COMMUNITY_FOLLOWING, publicBoardPath, publicBoardUrl } from '@/lib/boards/board-routes';
import { addedWhen, boardSummary, lastAdded, listedAbove, searchCommunity, trackerCounts, type OrgNews } from '@/lib/boards/community';
import { APPEAR, RISE_IN, riseDelay } from '@/lib/core/motion';
import { cn, formatBillHeadline, todayHawaii } from '@/lib/core/utils';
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
function BillTitle({ children, onOpen, whole, className }: {
  children: string;
  onOpen: () => void;
  /** Narrower than this, pressing anywhere on the (relative) row around it works too. */
  whole?: 'md' | 'lg';
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'rounded-sm text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        whole === 'md' && 'max-md:after:absolute max-md:after:inset-0',
        whole === 'lg' && 'max-lg:after:absolute max-lg:after:inset-0',
        className,
      )}
    >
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
      <div className="relative mt-4 sm:mt-5">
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
      aria-label="Your team"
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
          Your team. {mine.billCount === 0 ? 'No bills yet' : bills(mine.billCount)}{mine.publicBoard ? `, ${followers}` : mine.billCount > 0 && ', seen only by members'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 max-md:w-full max-md:[&>*]:flex-auto max-md:[&>*]:px-2.5 max-md:[&_svg]:hidden">
        {mine.publicBoard && <CopyLinkButton url={publicBoardUrl(mine.slug)} label="Copy link to your board" text="Copy link" className="max-md:h-11" />}
        {(mine.publicBoard || isAdmin) && (
          <Button asChild size="sm" variant="outline" className="max-md:h-11">
            <Link href={publicBoardPath(mine.slug)}>View board</Link>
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

/** Up to three bills most organizations track: cards side by side, or one card of rows where three don't fit. */
function TopBills({ list, counts, onOpen }: { list: BillSearchResult[]; counts: Map<string, number>; onOpen: (id: string) => void }) {
  return (
    <section className={cn('mt-7', RISE_IN)} style={riseDelay(2)}>
      <h2 className={HEADING}>Tracked by the most organizations</h2>
      <ul className="mt-3 max-lg:divide-y max-lg:divide-rule max-lg:rounded-xl max-lg:border max-lg:bg-paper-raised lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-4">
        {list.map((bill) => {
          const { number, title, status, tone } = facts(bill);
          return (
            // Narrow: number, title, status and count beside Track. Wider: the first
            // row is the tinted strip, then title, description, count and Track.
            <li key={bill.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden px-4 py-3 lg:grid-rows-[auto_auto_1fr_auto] lg:gap-x-0 lg:rounded-xl lg:border lg:bg-paper-raised lg:p-0">
              <p className={cn('docket col-start-1 text-sm leading-5 max-lg:text-ulu lg:self-stretch lg:py-2 lg:pl-4', tone.bg, 'max-lg:bg-transparent')}>{number}</p>
              <h3 className="col-start-1 font-display text-base font-bold leading-[21px] lg:col-span-2 lg:px-4 lg:pt-3 lg:text-[17px] lg:leading-[22px]">
                <BillTitle onOpen={() => onOpen(bill.id)} whole="lg">{title}</BillTitle>
              </h3>
              <p className={cn('col-start-1 text-sm font-bold lg:col-start-2 lg:row-start-1 lg:self-stretch lg:py-2 lg:pr-4', tone.text, tone.bg, 'max-lg:bg-transparent')}>{status}</p>
              <p className="text-sm max-lg:hidden lg:col-span-2 lg:line-clamp-3 lg:self-start lg:px-4 lg:pt-1">{bill.description}</p>
              <p className="col-start-1 text-sm text-ink-muted lg:row-start-4 lg:py-3 lg:pl-4">{organizations(counts.get(bill.id) ?? 0)}</p>
              <div className="col-start-2 max-lg:row-span-4 max-lg:row-start-1 relative lg:row-start-4 lg:py-3 lg:pr-4"><Track bill={bill} /></div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One bill to consider. Phones: words beside Track, what it does underneath. Wider: number, title, status and Track across. */
function BillRow({ bill, onOpen }: { bill: BillSearchResult; onOpen: (id: string) => void }) {
  const { number, title, status, tone } = facts(bill);
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-rule py-2.5 md:grid-cols-[68px_minmax(0,1fr)_152px_auto]">
      <span className="docket text-sm leading-[21px] text-ulu max-md:col-start-1 md:row-start-1">{number}</span>
      <div className="col-start-1 md:col-start-2 md:row-start-1">
        <BillTitle onOpen={() => onOpen(bill.id)} whole="md" className="text-[15px] font-bold leading-[21px]">{title}</BillTitle>
      </div>
      <span className={cn('col-start-1 text-sm font-semibold md:col-start-3 md:row-span-2 md:row-start-1', tone.text)}>{status}</span>
      {bill.description && (
        <p className="mt-0.5 line-clamp-2 text-sm max-md:col-span-2 max-md:row-start-4 md:col-start-2 md:row-start-2">{bill.description}</p>
      )}
      <div className="relative col-start-2 row-span-3 row-start-1 md:col-start-4 md:row-span-2"><Track bill={bill} /></div>
    </li>
  );
}

function OrgCard({ org, picks, above, community, onOpen, slot, featured }: {
  org: CommunityOrg;
  /** The bills to show from its board. */
  picks: BillSearchResult[];
  /** Its bills that are already higher on the page. */
  above?: BillSearchResult[];
  community: Community;
  onOpen: (id: string) => void;
  /** Its place in the page's arrival; none when the list only changes in place. */
  slot?: number;
  /** The card the Community tour points at. */
  featured?: boolean;
}) {
  const { lead, shared } = boardSummary(org, community.bills, community.compares);
  const rows = picks.length > 0 || !!above?.length;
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
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[250px_minmax(0,1fr)]">
          <div>
            {identity}
            <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1">{follow}{board}</div>
          </div>
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-2 pb-2 text-sm text-ink-muted">
              <b className="text-[15px] font-bold text-ink">{lead}</b>
              {shared && <span>{shared}</span>}
            </p>
            {picks.length > 0 && <ul className={cn(!above?.length && '-mb-2.5')}>{picks.map((bill) => <BillRow key={bill.id} bill={bill} onOpen={onOpen} />)}</ul>}
            {!!above?.length && (
              <p className="border-t border-rule pt-2.5 text-sm text-ink-muted">{listedAbove(above.map((b) => spacedNumber(b.bill_number)))}</p>
            )}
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
            <div key={i} className={cn(CARD, 'grid gap-x-8 gap-y-5 p-4 md:px-5 lg:grid-cols-[250px_minmax(0,1fr)]')}>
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

/** The search, kept as ?q= in the address so coming back to the list finds it as it was. */
function useQueryInAddress() {
  const [query, setQuery] = useState(useSearchParams().get('q') ?? '');
  useEffect(() => {
    // Not on every key: Safari refuses more than 100 address changes in 30 seconds.
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      if ((url.searchParams.get('q') ?? '') === query.trim()) return;
      if (query.trim()) url.searchParams.set('q', query.trim());
      else url.searchParams.delete('q');
      window.history.replaceState(null, '', url);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);
  return [query, setQuery] as const;
}

export function CommunityBrowse() {
  const { community, plan, failed, retrying, retry } = useCommunity();
  const [query, setQuery] = useQueryInAddress();
  const { open, dialog } = useOpenBill(community);
  const loading = useHeldLoading(!community && !failed);
  const shown = !loading && community && plan ? { community, plan } : null;
  const place = useListPlace(!!shown);

  return (
    <div className={WIDTH} {...place}>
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

const billsById = (community: Community, ids: string[] = []) => ids.flatMap((id) => community.bills.find((b) => b.id === id) ?? []);

function BrowseList({ community, plan, onOpen }: { community: Community; plan: Plan; onOpen: (id: string) => void }) {
  const orgById = new Map(community.orgs.map((o) => [o.tenantId, o]));
  const listed = plan.orgs.flatMap((o) => orgById.get(o.tenantId) ?? []);
  const empty = plan.empty.flatMap((id) => orgById.get(id) ?? []);
  const planned = new Map(plan.orgs.map((o) => [o.tenantId, o]));
  const top = billsById(community, plan.top);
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
              <OrgCard
                key={org.tenantId}
                org={org}
                picks={billsById(community, planned.get(org.tenantId)?.bills)}
                above={billsById(community, planned.get(org.tenantId)?.above)}
                community={community}
                onOpen={onOpen}
                slot={3 + i}
                featured={i === featured}
              />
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
              <OrgCard key={org.tenantId} org={org} picks={billsById(community, plan.orgs.find((o) => o.tenantId === org.tenantId)?.best)} community={community} onOpen={onOpen} />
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

/** New bills listed under an organization before asking for the rest. */
const NEWS_LIMIT = 3;

/** What one followed organization added lately. */
function NewsCard({ org, news, community, onOpen, slot }: {
  org: CommunityOrg;
  news: OrgNews;
  community: Community;
  onOpen: (id: string) => void;
  slot: number;
}) {
  const [all, setAll] = useState(false);
  const added = billsById(community, news.bills);
  // One more is a row, not a button that takes a row's place.
  const limit = all || added.length <= NEWS_LIMIT + 1 ? added.length : NEWS_LIMIT;
  return (
    <li className={cn(CARD, 'px-4 pt-4 md:px-5', limit < added.length ? 'pb-4' : 'pb-1.5', RISE_IN)} style={riseDelay(slot)}>
      <div className="flex items-center gap-3 pb-3">
        <OrgInitials name={org.name} className="h-9 w-9 text-sm" />
        <h3 className="min-w-0 flex-1 text-[15px] leading-[21px]"><b className="font-bold">{org.name}</b> added {bills(added.length)}</h3>
        <span className="shrink-0 text-sm text-ink-muted">{addedWhen(news, todayHawaii())}</span>
      </div>
      <ul>{added.slice(0, limit).map((bill) => <BillRow key={bill.id} bill={bill} onOpen={onOpen} />)}</ul>
      {limit < added.length && (
        <Button size="sm" variant="outline" className="max-md:h-11" onClick={() => setAll(true)}>
          Show {added.length - limit} more<span className="sr-only"> from {org.name}</span>
        </Button>
      )}
    </li>
  );
}

/** A followed organization, in one line. */
function FollowedOrg({ org, community, quiet }: {
  org: CommunityOrg;
  community: Community;
  /** It added nothing lately, so say when it last did. */
  quiet: boolean;
}) {
  const { lead } = boardSummary(org, community.bills, community.compares);
  const last = quiet ? lastAdded(org, todayHawaii()) : null;
  return (
    <li className="grid items-center gap-x-4 gap-y-3 p-4 md:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_auto] md:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <OrgInitials name={org.name} />
        <div className="min-w-0">
          <h3 className={cn(HEADING, 'text-[17px]')}>{org.name}</h3>
          {org.description && <p className="line-clamp-2 text-sm">{org.description}</p>}
        </div>
      </div>
      <div className="text-sm">
        <p className={cn('font-bold', lead.startsWith('You') && 'text-kalo')}>{lead}</p>
        {last && <p className="text-ink-muted">{last}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 max-md:flex-row-reverse max-md:justify-end">
        <Link href={publicBoardPath(org.slug)} className={cn(TEXT_LINK, 'inline-flex items-center max-md:min-h-11')}>
          {org.billCount > 1 ? `See all ${org.billCount} bills` : 'See their board'}
          <span className="sr-only">: {org.name}</span>
        </Link>
        <FollowButton org={org} following={org.isFollowing} />
      </div>
    </li>
  );
}

/** What the organizations the viewer follows have added lately, then the organizations. */
export function CommunityFollowing() {
  const { community, plan, news, followedOnArrival, failed, retrying, retry } = useCommunity();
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
  const place = useListPlace(!loading && !!community);

  return (
    <div className={cn(WIDTH, 'pt-2')} {...place}>
      <h1 className={cn('font-display text-[26px] font-bold leading-[30px] tracking-[-0.025em]', RISE_IN)}>Following</h1>
      {loading || oldOrg ? <ListLoading /> : failed ? <ListFailed onRetry={retry} retrying={retrying} /> : community && plan && (
        orgs.length === 0 ? (
          <NoteCard title="You don’t follow anyone yet" className={cn('mx-auto mt-6', RISE_IN)} actions={<BrowseOrgsLink />}>
            Follow an organization to see the bills it adds.
          </NoteCard>
        ) : (
          <>
            {news.length === 0 ? (
              <p className={cn('mt-1 text-[15px]', RISE_IN)}>Nothing added in the last two weeks.</p>
            ) : (
              <section className="mt-5 md:mt-6">
                <h2 className={cn(HEADING, RISE_IN)} style={riseDelay(1)}>Added in the last two weeks</h2>
                <ul className="mt-3 grid gap-3 md:gap-4">
                  {news.map((n, i) => {
                    const org = orgs.find((o) => o.tenantId === n.tenantId);
                    return org && <NewsCard key={n.tenantId} org={org} news={n} community={community} onOpen={open} slot={1 + i} />;
                  })}
                </ul>
              </section>
            )}
            <section className={cn('mt-6 md:mt-7', RISE_IN)} style={riseDelay(1 + news.length)}>
              <h2 className={HEADING}>Organizations you follow</h2>
              <ul className={cn(CARD, 'mt-3 divide-y divide-rule')}>
                {orgs.map((org) => (
                  <FollowedOrg key={org.tenantId} org={org} community={community} quiet={!news.some((n) => n.tenantId === org.tenantId)} />
                ))}
              </ul>
            </section>
          </>
        )
      )}
      {dialog}
    </div>
  );
}
