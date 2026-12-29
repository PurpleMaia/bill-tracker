'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/contexts/auth-context';
import { toast } from '@/hooks/use-toast';
import { data } from '@/lib/data-client';
import type { BillPositions } from '@/types/positions';
import type { TestimonyPosition } from '@/types/testimony';

export const POSITIONS_KEY = ['bill-positions'];

/**
 * Where the signed-in person stands on each bill: the one answer the bill
 * details, the contact page, the testimony writer and Take Action all share.
 */
export function usePositions() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;
  const query = useQuery({
    queryKey: [...POSITIONS_KEY, userId],
    queryFn: () => data.positions.list(),
    enabled: !!userId,
  });

  /** Shows the answer at once, and puts the old one back if it can't be saved. */
  const setPosition = useCallback(
    async (billId: string, position: TestimonyPosition | null) => {
      const key = [...POSITIONS_KEY, userId];
      await queryClient.cancelQueries({ queryKey: key });
      const put = (value: TestimonyPosition | null | undefined) =>
        queryClient.setQueryData<BillPositions | null>(key, (current) => {
          const next: BillPositions = { ...current };
          if (value) next[billId] = value;
          else delete next[billId];
          return next;
        });
      const before = queryClient.getQueryData<BillPositions | null>(key)?.[billId];
      put(position);
      try {
        await data.positions.set({ billId, position });
      } catch {
        put(before);
        toast({ title: 'Your position wasn’t saved', description: 'Please try again.', variant: 'destructive' });
      }
    },
    [queryClient, userId],
  );

  return {
    positions: (userId && query.data) || {},
    /** Still finding out. False when signed out, and when it failed. */
    loading: !!userId && query.isLoading,
    setPosition,
  };
}
