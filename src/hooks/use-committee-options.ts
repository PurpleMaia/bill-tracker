'use client';

import { useQuery } from '@tanstack/react-query';
import { data } from '@/lib/data-client';
import type { CommitteeOption } from '@/db/queries/committees';

/**
 * Committee picker options (active committees, by chamber then name). Static
 * for a session, so fetched once per page load and shared by the rail, the
 * mobile sheet and the filter chips via the cache.
 */
export function useCommitteeOptions() {
  return useQuery<CommitteeOption[]>({
    queryKey: ['committees', 'options'],
    queryFn: () => data.committees.getOptions(),
    staleTime: Infinity,
  });
}
