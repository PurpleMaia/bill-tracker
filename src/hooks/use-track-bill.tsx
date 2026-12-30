'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ToastAction } from '@/components/ui/toast';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { toast } from '@/hooks/use-toast';
import { markOnBoard } from '@/hooks/use-community';
import { useViewOnBoard } from '@/hooks/use-view-on-board';
import { billActionHref, stripBillParam } from '@/lib/bills/bill-dialog-url';
import { trackedMessage, type TrackTarget } from '@/lib/bills/track-target';
import { data } from '@/lib/data-client';

/** Long enough to read it and press one of its buttons. */
const DURATION_MS = 10_000;

/** Says a bill was tracked, and offers what to do about it next. */
export function useTrackedToast() {
  const { activeTenant } = useAuth();
  const { testimonyStatuses, teamTestimony } = useBills();
  const router = useRouter();
  const viewOnBoard = useViewOnBoard();
  return useCallback(
    (bill: TrackTarget, { isNew = true, archived }: { isNew?: boolean; archived: boolean }) => {
      const { title, hearing, next, write } = trackedMessage(bill, {
        orgName: activeTenant?.name ?? null,
        isNew,
        testimonyState: testimonyStatuses[bill.id],
        teamTestified: (teamTestimony[bill.id]?.submittedBy.length ?? 0) > 0,
        now: new Date(),
      });
      toast({
        title,
        description: (hearing || next) && (
          <>
            {hearing && <>Its hearing is <b>{hearing}</b>. </>}
            {next}
          </>
        ),
        duration: DURATION_MS,
        actions: (
          <>
            {write && (
              <ToastAction asChild altText={`Write testimony for ${bill.bill_number}`}>
                <Button
                  size="sm"
                  variant={write === 'soon' ? 'act' : 'act-outline'}
                  onClick={() => router.push(billActionHref(bill.id, 'testimony', stripBillParam(window.location.pathname + window.location.search)))}
                >
                  Write testimony
                </Button>
              </ToastAction>
            )}
            <ToastAction asChild altText={`See ${bill.bill_number} on the board`}>
              <Button size="sm" variant="outline" onClick={() => viewOnBoard(bill.id, archived)}>See your board</Button>
            </ToastAction>
          </>
        ),
      });
    },
    [activeTenant?.name, testimonyStatuses, teamTestimony, router, viewOnBoard],
  );
}

/** Tracks a bill to the active org's board (or your own) and says so. True when it worked. */
export function useTrackBill() {
  const { activeTenant } = useAuth();
  const { refreshBills } = useBills();
  const queryClient = useQueryClient();
  const trackedToast = useTrackedToast();
  return useCallback(
    async (bill: TrackTarget): Promise<boolean> => {
      try {
        const result = await data.bills.trackBillById({ billId: bill.id, tenantId: activeTenant?.tenantId });
        // Search pages and recommendations cache what is tracked. The board reads
        // BillsProvider, which these keys don't touch, so refresh that too.
        queryClient.invalidateQueries({ queryKey: ['bills', 'search'] });
        queryClient.invalidateQueries({ queryKey: ['recommendations'] });
        markOnBoard(queryClient, bill.id);
        void refreshBills();
        trackedToast(bill, { isNew: result.tracked, archived: result.archived });
        return true;
      } catch (error) {
        toast({
          title: `Couldn’t track ${bill.bill_number}`,
          description: error instanceof Error ? error.message : 'Please try again.',
          variant: 'destructive',
        });
        return false;
      }
    },
    [activeTenant?.tenantId, queryClient, refreshBills, trackedToast],
  );
}
