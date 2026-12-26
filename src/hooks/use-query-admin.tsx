'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { getAllAccounts, getAllInternBills } from '@/app/actions/admin';
import type { OrgInvite } from '@/lib/tenants/org-people';
import type { BillWithInterns, PendingUser } from '@/types/admin';

type ActionResult<T> = { success: boolean; data?: T; error?: string };

/** The value of an admin action, or its error thrown. */
async function unwrap<T>(result: Promise<ActionResult<T>>): Promise<T> {
  const { success, data, error } = await result;
  if (!success || data === undefined) throw new Error(error);
  return data;
}

async function fetchInvites(tenantId: string): Promise<OrgInvite[]> {
  const res = await fetch(`/api/tenants/${tenantId}/invites`);
  if (!res.ok) throw new Error('Failed to fetch invites');
  return (await res.json()).invites;
}

export interface AdminData {
  tenantId: string;
  people: UseQueryResult<PendingUser[]>;
  bills: UseQueryResult<BillWithInterns[]>;
  invites: UseQueryResult<OrgInvite[]>;
  /** Read everything on the page again, after a change. */
  refresh: () => Promise<void>;
}

/** Everything the Admin page shows about one organization. */
export function useAdminData(tenantId: string): AdminData {
  const queryClient = useQueryClient();
  const people = useQuery({
    queryKey: ['admin', 'people', tenantId],
    queryFn: () => unwrap(getAllAccounts(tenantId)),
    staleTime: 30_000,
  });
  const bills = useQuery({
    queryKey: ['admin', 'bills', tenantId],
    queryFn: () => unwrap(getAllInternBills(tenantId)),
    staleTime: 30_000,
  });
  const invites = useQuery({
    queryKey: ['admin', 'invites', tenantId],
    queryFn: () => fetchInvites(tenantId),
    staleTime: 30_000,
  });
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ['admin'] }), [queryClient]);
  return { tenantId, people, bills, invites, refresh };
}
