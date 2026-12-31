'use client';

import { useCallback, useMemo, useState } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/contexts/auth-context';
import { toast } from '@/hooks/use-toast';
import { planCommunity, recentlyAdded, type CommunityPlan, type OrgNews } from '@/lib/boards/community';
import { todayHawaii } from '@/lib/core/utils';
import { data } from '@/lib/data-client';
import type { Community, CommunityOrg } from '@/types/tenant';

const COMMUNITY = 'community';
const BOARD_IDS = 'board-bill-ids';

/** Who is looking, and with which organization open. Null until both are known. */
function useViewer() {
  const { user, loading, activeTenant, memberships } = useAuth();
  // The active organization is picked just after the user is known.
  const ready = !loading && (!user || memberships.length === 0 || !!activeTenant);
  return { ready, userId: user?.id ?? null, tenantId: activeTenant?.tenantId };
}

/** A bill was added to the viewer's board: what is on screen says so without reloading. */
export function markOnBoard(client: QueryClient, billId: string) {
  client.setQueriesData<string[]>({ queryKey: [BOARD_IDS] }, (ids) => (ids && !ids.includes(billId) ? [...ids, billId] : ids));
  client.setQueriesData<Community>({ queryKey: [COMMUNITY] }, (c) => {
    if (!c || !c.bills.some((b) => b.id === billId && !b.is_tracked)) return c;
    return {
      ...c,
      bills: c.bills.map((b) => (b.id === billId ? { ...b, is_tracked: true } : b)),
      mine: c.mine && { ...c.mine, billCount: c.mine.billCount + 1 },
    };
  });
}

/** The viewer's board changed somewhere else: load Community afresh on the next visit. */
export function forgetCommunity(client: QueryClient) {
  client.removeQueries({ queryKey: [COMMUNITY] });
  client.removeQueries({ queryKey: [BOARD_IDS] });
}

/** The Community list, in an order that stays put while the page is open. */
export function useCommunity() {
  const { ready, userId, tenantId } = useViewer();
  const query = useQuery({
    queryKey: [COMMUNITY, userId, tenantId ?? null],
    queryFn: () => data.boards.getCommunity({ tenantId: userId ? tenantId : undefined }),
    enabled: ready,
    retry: 1,
  });
  const viewer = `${userId}:${tenantId}`;
  const [arrived, setArrived] = useState<{ viewer: string; plan: CommunityPlan; news: OrgNews[]; followed: string[] } | null>(null);
  if (query.data && arrived?.viewer !== viewer) {
    setArrived({
      viewer,
      plan: planCommunity(query.data),
      news: recentlyAdded(query.data, todayHawaii()),
      followed: query.data.orgs.filter((o) => o.isFollowing).map((o) => o.tenantId),
    });
  }
  const current = arrived?.viewer === viewer ? arrived : null;
  return {
    community: current ? query.data : undefined,
    plan: current?.plan,
    /** What the organizations followed on arrival added lately. */
    news: current?.news ?? [],
    /** Who the viewer followed on arrival, so unfollowing here doesn't pull the card away. */
    followedOnArrival: current?.followed ?? [],
    failed: query.isError && !query.data,
    retrying: query.isError && query.isFetching,
    retry: () => void query.refetch(),
  };
}

/** The ids of the bills on the viewer's board; null while loading, signed out, or when it fails. */
export function useViewerBoardIds(wanted: boolean): { ids: Set<string> | null; loading: boolean } {
  const { ready, userId, tenantId } = useViewer();
  const query = useQuery({
    queryKey: [BOARD_IDS, userId, tenantId ?? null],
    queryFn: () => data.boards.getMyTrackedBillIds({ tenantId }),
    enabled: wanted && ready && !!userId,
    retry: 1,
  });
  // Stable, so the board's memoized cards don't all re-render.
  const ids = useMemo(() => (query.data ? new Set(query.data) : null), [query.data]);
  return { ids, loading: wanted && (!ready || (!!userId && query.isLoading)) };
}

/** Follows or unfollows an organization. True when it worked; says so when it didn't. */
export function useFollowOrg() {
  const client = useQueryClient();
  return useCallback(
    async (org: Pick<CommunityOrg, 'tenantId' | 'name'>, follow: boolean): Promise<boolean> => {
      try {
        await data.boards[follow ? 'follow' : 'unfollow']({ tenantId: org.tenantId });
      } catch {
        toast({
          title: `Couldn’t ${follow ? 'follow' : 'unfollow'} ${org.name}`,
          description: 'Check your connection, then try again.',
          variant: 'destructive',
        });
        return false;
      }
      client.setQueriesData<Community>({ queryKey: [COMMUNITY] }, (c) =>
        c && { ...c, orgs: c.orgs.map((o) => (o.tenantId === org.tenantId ? { ...o, isFollowing: follow } : o)) },
      );
      return true;
    },
    [client],
  );
}
