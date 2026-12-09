'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PublicOrg, MyOrg } from '@/types/tenant';
import { data } from '@/lib/data-client';
import { useActiveBoards } from '@/hooks/contexts/active-boards-context';
import { useAuth } from '@/hooks/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { ToastAction } from '@/components/ui/toast';
import { toast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowRight, Building2, Check, ExternalLink, Eye, FileText, Globe, Lock, LogIn, Plus, Search, Settings, Star, Users } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { PageIntro } from '@/components/main/page-intro';
import { RISE_IN, riseDelay } from '@/lib/core/motion';
import { LoginLink } from '@/components/auth/login-link';
import { ScrollToTopButton } from '@/components/main/scroll-to-top-button';
import { publicBoardPath, publicBoardUrl } from '@/lib/boards/board-routes';
import { CopyLinkButton } from './copy-link-button';
import { OrganizationDialog, type OrganizationTab } from '@/components/admin/organization-dialog';
import { featuredOrgIndex } from '@/lib/tour/page-tours';

// Skeleton mirroring one OrgCard's shape while the list loads.
function OrgCardSkeleton() {
  return (
    <li className="flex flex-col rounded-xl border bg-card p-5 shadow-[0_1px_3px_hsl(var(--ink)/0.12)] sm:flex-row sm:items-start sm:gap-5">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-3">
          <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <div className="flex gap-3">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        </div>
        <div className="mt-3 space-y-1.5">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </div>
      <div className="mt-4 shrink-0 space-y-2 sm:mt-0 sm:w-64">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="mt-4 h-9 w-full rounded-md" />
      </div>
    </li>
  );
}

// Skeleton for the right-column blobs (At a glance / Following).
function SideBlobSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <Skeleton className="mb-3 h-4 w-28" />
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-4 w-8" />
          </div>
        ))}
      </div>
    </div>
  );
}

// Full-page loading state: same two-column shape as the loaded page.
function BrowseSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="min-w-0 flex-1">
          <Skeleton className="mb-4 h-10 w-full rounded-md" />
          <ul className="flex flex-col gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <OrgCardSkeleton key={i} />
            ))}
          </ul>
        </div>
        <aside className={cn('order-first flex shrink-0 flex-col gap-4 lg:order-none lg:w-72', RISE_IN)} style={riseDelay(2)}>
          <SideBlobSkeleton rows={2} />
          <SideBlobSkeleton rows={3} />
        </aside>
      </div>
    </div>
  );
}

// Orientation block: explains what Active Boards is and how following works, so
// the page reads as purposeful even when only a handful of orgs are listed.
function BrowseIntro({ orgCount, children }: { orgCount: number; children?: React.ReactNode }) {
  const steps = [
    { icon: Star, title: 'Follow an org', text: 'Its board shows up under the Following tab.' },
    { icon: Eye, title: 'Open any board', text: 'Public boards open for anyone — no account needed. They’re read-only.' },
    { icon: Plus, title: 'Track this bill', text: 'Track any of their bills onto your own board with one click.' },
  ];
  return (
    <div className={cn('mb-6', RISE_IN)}>
      <PageIntro
        tone="purple"
        icon="/icons/pages/community.svg"
        kicker={
          orgCount > 0 ? (
            <>
              Community &middot; {orgCount} {orgCount === 1 ? 'org has' : 'orgs have'} shared a board
            </>
          ) : (
            'Community'
          )
        }
        titleAs="h2"
        title="Organizations tracking bills"
        description="See which bills other organizations are following, and pull the ones you care about onto your own board."
      >
        {children && <div className="mt-4">{children}</div>}
        {/* How-it-works steps: desktop only. On phones they pushed the list a
            screen down; the line above already says what the page is for. */}
        <div className="mt-5 hidden gap-3 border-t border-primary-foreground/20 pt-4 md:grid md:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky text-primary">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-sm font-semibold">
                  <span className="sr-only">{i + 1}. </span>
                  {title}
                </p>
                <p className="mt-0.5 text-xs text-primary-foreground/80">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </PageIntro>
    </div>
  );
}

// The viewer's own org, pinned above the discovery list. Olive background so it
// reads unmistakably as "yours" against the white browse cards. Read-only: it
// only points admins to Org Settings and tells members to ask their admin.
function MyOrgCard() {
  const { activeTenant } = useAuth();
  const [org, setOrg] = useState<MyOrg | null>(null);
  const [loaded, setLoaded] = useState(false);
  // Admins open Organization Settings right from the card; closing it reloads
  // the card so a new description or visibility shows at once.
  const [orgTab, setOrgTab] = useState<OrganizationTab | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const tenantId = activeTenant?.tenantId;
  const isAdmin = activeTenant?.orgRole === 'admin';

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    // Only the first load shows placeholders; a reload swaps data in place.
    if (reloadKey === 0) setLoaded(false);
    data.boards
      .getMyOrgStats({ tenantId })
      .then((res) => {
        if (!cancelled) setOrg(res);
      })
      // Fail silent — the discovery list below is unaffected.
      .catch(() => {
        if (!cancelled) setOrg(null);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [tenantId, reloadKey]);

  const handleOrgTabChange = (tab: OrganizationTab | null) => {
    setOrgTab(tab);
    if (tab === null) setReloadKey((k) => k + 1);
  };

  const settingsLink = (
    <button
      type="button"
      onClick={() => setOrgTab('settings')}
      className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
    >
      <Settings className="h-3 w-3" />
      Organization Settings
    </button>
  );

  // Not a member of any org (public/logged-out) — nothing to show.
  if (!activeTenant) return null;

  const displayName = org?.name ?? activeTenant.name;

  return (
    <div
      className={cn('mb-6 rounded-xl border border-olive/40 bg-olive-soft p-5 shadow-[0_1px_3px_hsl(var(--ink)/0.12)]', RISE_IN)}
      style={riseDelay(1)}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-olive-dark">
          Your organization
        </p>
        {org && (
          <span
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold',
              org.publicBoard
                ? 'bg-card text-olive-dark'
                : 'bg-card text-lehua',
            )}
          >
            {org.publicBoard ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            {org.publicBoard ? 'Public' : 'Private'}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-start">
        {/* Identity + counts — 1/3 width */}
        <div className="flex min-w-0 flex-col sm:basis-2/3">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-display text-xl font-bold leading-tight tracking-[-0.01em] sm:line-clamp-1">{displayName}</p>
            {org ? (
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  {org.billCount} {org.billCount === 1 ? 'bill' : 'bills'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {org.followerCount} {org.followerCount === 1 ? 'follower' : 'followers'}
                </span>
              </div>
            ) : loaded ? null : (
              <div className="mt-2 h-3 w-24 animate-pulse rounded bg-olive/20" />
            )}
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            {!isAdmin ? (
              'Ask your organization admin to update these details.'
            ) : (
              <>Edit how your organization is viewed in {settingsLink}.</>
            )}
          </p>

          {org && <PublicLinkRow publicBoard={org.publicBoard} slug={org.slug} isAdmin={isAdmin} />}
        </div>

        {/* Bills-they-track preview — 2/3 width */}
        <div className="min-w-0 sm:basis-1/3">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-olive-dark">
            Bills your org tracks
          </p>
          {org && org.sampleBills.length > 0 ? (
            <ul className="space-y-1">
              {org.sampleBills.map((b) => (
                <li key={b.id} className="flex items-baseline gap-2 text-xs">
                  <span className="docket shrink-0 rounded-full bg-card px-2 py-[3px] text-primary">
                    {b.billNumber ?? '—'}
                  </span>
                  <span className="line-clamp-2 sm:line-clamp-1 text-foreground/80">{b.billTitle ?? 'Untitled'}</span>
                </li>
              ))}
            </ul>
          ) : loaded ? (
            <p className="text-xs italic text-muted-foreground">No bills tracked yet.</p>
          ) : (
            <div className="space-y-1.5">
              <div className="h-3 w-full animate-pulse rounded bg-olive/20" />
              <div className="h-3 w-3/4 animate-pulse rounded bg-olive/20" />
            </div>
          )}
        </div>
      </div>

      {isAdmin && <OrganizationDialog tab={orgTab} onTabChange={handleOrgTabChange} />}
    </div>
  );
}

/**
 * Your org's shareable board link — what an org pastes on its website, in a
 * newsletter or in an email. Private boards have no link yet; admins are told
 * how to get one in the card's hint line, members here.
 */
function PublicLinkRow({ publicBoard, slug, isAdmin }: { publicBoard: boolean; slug: string; isAdmin: boolean }) {
  if (!publicBoard) {
    if (isAdmin) return null;
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Your board is private. Ask your admin to make it public to get a shareable link.
      </p>
    );
  }
  const url = publicBoardUrl(slug);
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Public link · anyone can view
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border border-olive/40 bg-card px-2 py-1.5 text-xs">
          {url}
        </code>
        <CopyLinkButton url={url} />
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link href={publicBoardPath(slug)} aria-label="Open your public board">
            <ExternalLink className="h-4 w-4 sm:mr-1.5" />
            <span className="sr-only sm:not-sr-only">Open</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}

function boardHref(tenantId: string) {
  return `/community/following?org=${encodeURIComponent(tenantId)}`;
}

function OrgCard({
  org,
  index,
  busy,
  onToggle,
  isLoggedOut,
  featured,
}: {
  org: PublicOrg;
  /** Position in the list — its slot in the entrance cascade. */
  index: number;
  /** The card the Community page tour points at (Food+ when listed). */
  featured: boolean;
  busy: boolean;
  onToggle: () => void;
  isLoggedOut: boolean;
}) {
  const initials = org.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <li
      className={cn(
        // relative: anchors the name link's stretched hit area (below), which
        // makes the whole card open the board.
        'group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card shadow-[0_1px_3px_hsl(var(--ink)/0.12)] transition-[border-color,box-shadow] duration-150 hover:border-rule-strong hover:shadow-[0_2px_8px_hsl(var(--ink)/0.14)]',
        'has-[a[data-card-link]:focus-visible]:ring-2 has-[a[data-card-link]:focus-visible]:ring-ring has-[a[data-card-link]:focus-visible]:ring-offset-2',
        RISE_IN,
      )}
      // After the intro and Your organization card (slots 0–1). Searching only
      // removes cards, so the ones left stay put rather than replaying.
      style={riseDelay(2 + index)}
      data-page-tour={featured ? 'featured-org' : undefined}
    >
      {/* Identity band: Light Blue tint so each org reads as its own card */}
      <div className="flex flex-wrap items-center gap-3 border-b border-ink/10 bg-secondary px-5 py-3">
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary font-display text-sm font-bold text-primary-foreground"
        >
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          {/* The card's one link. Its ::after covers the whole card, so a click
              anywhere opens the board, while screen readers hear a single link
              named after the org. The follow button sits above it (z-10). */}
          <Link
            href={publicBoardPath(org.slug)}
            data-card-link
            aria-label={`View ${org.name}’s board`}
            className="line-clamp-2 font-display text-lg font-bold leading-tight tracking-[-0.01em] text-uala outline-none after:absolute after:inset-0 sm:line-clamp-1"
          >
            {org.name}
          </Link>
          <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <FileText className="h-3 w-3" />
              {org.billCount} {org.billCount === 1 ? 'bill' : 'bills'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" />
              {org.followerCount} {org.followerCount === 1 ? 'follower' : 'followers'}
            </span>
          </div>
        </div>

        {/* Following is per-user state, so logged-out visitors get a sign-in
            prompt rather than a button whose request the API would reject.
            relative z-10 lifts it above the card-wide link so it stays clickable. */}
        <div className="relative z-10 flex shrink-0 gap-2" data-page-tour={featured ? 'featured-follow' : undefined}>
          {isLoggedOut ? (
            <Button asChild size="sm" variant="act">
              <LoginLink>
                <LogIn className="mr-1 h-4 w-4" />
                Login to follow
              </LoginLink>
            </Button>
          ) : (
            <Button
              variant={org.isFollowing ? 'outline' : 'act'}
              size="sm"
              disabled={busy}
              onClick={onToggle}
              aria-pressed={org.isFollowing}
            >
              {org.isFollowing ? (
                <>
                  <Check className="mr-1.5 h-4 w-4" /> Following
                </>
              ) : (
                <>
                  <Star className="mr-1.5 h-4 w-4" /> Follow
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-start sm:gap-6">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className={cn('text-sm leading-relaxed', org.description ? 'text-foreground/80' : 'italic text-muted-foreground')}>
            {org.description || 'No description yet.'}
          </p>

          {/* Says the card opens a board. Always visible: phones have no hover.
              Decorative — the card link above already carries this name. */}
          <span
            aria-hidden
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary"
          >
            View board
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>

        {/* Recent-bills preview */}
        <div className="shrink-0 border-t border-dashed pt-3 sm:w-64 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
          {org.sampleBills.length > 0 ? (
            <>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
                Bills they track
              </p>
              <ul className="space-y-1.5">
                {org.sampleBills.map((b) => (
                  <li key={b.id} className="flex items-baseline gap-2 text-xs">
                    <span className="docket shrink-0 rounded-full bg-secondary px-2 py-[3px] text-primary">
                      {b.billNumber ?? '—'}
                    </span>
                    <span className="line-clamp-2 text-foreground/80 sm:line-clamp-1">
                      {b.billTitle ?? 'Untitled'}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-xs italic text-muted-foreground">No bills tracked yet.</p>
          )}
        </div>
      </div>
    </li>
  );
}

// Right-column summary of the whole Active Boards space.
function StatBlob({ orgs }: { orgs: PublicOrg[] }) {
  const totalBills = orgs.reduce((sum, o) => sum + o.billCount, 0);
  const stats = [
    { label: 'Public Organizations', value: orgs.length },
    { label: 'Total Bills Tracked', value: totalBills },
  ];
  return (
    <div className="rounded-xl border bg-card p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.08)]">
      <h3 className="border-b border-border pb-2 text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
        At a glance
      </h3>
      <dl className="mt-3 space-y-3">
        {stats.map((s) => (
          <div key={s.label} className="flex items-baseline justify-between gap-2">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="font-display text-2xl font-extrabold tabular-nums text-primary">{s.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// Right-column list of the orgs the viewer already follows.
function FollowedOrgs({ orgs }: { orgs: PublicOrg[] }) {
  const following = orgs.filter((o) => o.isFollowing);
  return (
    <div className="rounded-xl border bg-card p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.08)]">
      <h3 className="flex items-baseline justify-between gap-2 border-b border-border pb-2 text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
        Following
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs tabular-nums text-primary">{following.length}</span>
      </h3>
      {following.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          You’re not following any orgs yet. Follow one to see its board under the Following tab.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {following.map((o) => (
            <li key={o.tenantId} className="truncate text-sm">
              <Link href={boardHref(o.tenantId)} className="font-semibold text-uala hover:underline">
                {o.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BrowseOrgsList() {
  const [orgs, setOrgs] = useState<PublicOrg[] | null>(null);
  const { follow, unfollow } = useActiveBoards();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // Only treat the viewer as logged out once the session has actually resolved,
  // so the Follow button doesn't flip from prompt to action on hydration.
  const isLoggedOut = !authLoading && !user;

  const load = useCallback(async () => {
    const list = await data.boards.listPublicOrgs();
    setOrgs(list);
  }, []);

  // Keyed on the viewer's identity, not just mount: isFollowing is computed
  // per-user server-side, so the anonymous response is wrong the moment someone
  // logs in through the "Login to follow" dialog. Without this refetch every
  // card would keep saying "Follow" for orgs they already follow.
  useEffect(() => {
    if (authLoading) return;
    load();
  }, [load, authLoading, user?.id]);

  const toggle = async (org: PublicOrg) => {
    setBusyId(org.tenantId);
    try {
      // follow/unfollow already refresh the followed-orgs set internally; we
      // only need to reload the public list here so this card's isFollowing
      // flag (and the follower count) reflect the change.
      if (org.isFollowing) {
        await unfollow(org.tenantId);
      } else {
        await follow(org.tenantId);
        // Point at where the board went — the moment someone is most likely to
        // notice the Following tab.
        toast({
          title: `Following ${org.name}`,
          description: 'Their board is now under the Following tab.',
          duration: 6000,
          action: (
            <ToastAction altText="View their board" onClick={() => router.push(boardHref(org.tenantId))}>
              View their board
            </ToastAction>
          ),
        });
      }
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    if (!orgs) return null;
    const q = query.trim().toLowerCase();
    if (!q) return orgs;
    return orgs.filter(
      (o) => o.name.toLowerCase().includes(q) || o.description.toLowerCase().includes(q),
    );
  }, [orgs, query]);

  const featuredIndex = featuredOrgIndex(filtered?.map((o) => o.name) ?? []);

  if (orgs === null) {
    return <BrowseSkeleton />;
  }

  if (orgs.length === 0) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <BrowseIntro orgCount={0} />
        <MyOrgCard />
        <div
          className={cn('flex flex-col items-center gap-2 rounded-xl border border-dashed border-rule-strong/50 bg-card py-16 text-center text-muted-foreground', RISE_IN)}
          style={riseDelay(2)}
        >
          <Building2 className="h-8 w-8" />
          <p className="text-sm">No public boards yet.</p>
          <p className="max-w-xs text-xs">
            Orgs show up here once they turn on public board visibility in their settings.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <BrowseIntro orgCount={orgs.length}>
        <div className="relative w-full">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search organizations…"
            className="h-11 bg-card pl-9 text-foreground"
            aria-label="Search organizations"
          />
        </div>
      </BrowseIntro>

      {/* Your org: full-width under the Community intro, above the columns */}
      <MyOrgCard />

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Left: search + Discover grid */}
        <div className="min-w-0 flex-1">

          {filtered && filtered.length === 0 ? (
            <div className={cn('flex flex-col items-center gap-2 py-16 text-center text-muted-foreground', RISE_IN)}>
              <Search className="h-8 w-8" />
              <p className="text-sm">No organizations match &ldquo;{query}&rdquo;.</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-4">
              {filtered?.map((org, i) => (
                <OrgCard
                  key={org.tenantId}
                  org={org}
                  index={i}
                  busy={busyId === org.tenantId}
                  onToggle={() => toggle(org)}
                  isLoggedOut={isLoggedOut}
                  featured={i === featuredIndex}
                />
              ))}
            </ul>
          )}
        </div>

        {/* Stat blob, then the orgs you follow. Below lg this stacks first, so
            your stats lead on phones/tablets; lg+ makes it the right column. */}
        <aside className={cn('order-first flex shrink-0 flex-col gap-4 lg:order-none lg:w-72', RISE_IN)} style={riseDelay(2)}>
          <StatBlob orgs={orgs} />
          {/* Following is per-user, so the panel is meaningless when logged out. */}
          {!isLoggedOut && <FollowedOrgs orgs={orgs} />}
        </aside>
      </div>

      <ScrollToTopButton label="Scroll back to top" />
    </div>
  );
}
