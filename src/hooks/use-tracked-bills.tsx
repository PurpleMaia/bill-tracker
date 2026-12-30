'use client';

import { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import { assignBillAction, unassignBillAction } from '@/app/actions/bill-assignment';
import { getBillTagsAction } from '@/app/actions/tags';
import { forgetCommunity } from '@/hooks/use-community';
import { useToast } from '@/hooks/use-toast';
import { useBills } from '@/hooks/contexts/bills-context';
import { Bill } from '@/types/legislation';

export function useTrackedBills() {
  const { user, activeTenant } = useAuth();
  const { setBills, addBill, updateBill } = useBills();
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  /**
   * Handles the tracking of a bill by the current user. Calls trackBill service and adds the bill to the list on success.
   * @param billUrl - The URL of the bill to track.
   * @returns A boolean indicating whether the tracking was successful.
   */
  const handleTrackBill = async (billUrl: string) => {
    if (!user) return false;
    try {
      const trackedBill = await data.bills.trackBillByUrl({ billUrl, tenantId: activeTenant?.tenantId });
      if (trackedBill) {
        // Add the bill to the list
        console.log('Bill tracked successfully, adding to list...');
        addBill(trackedBill);
        // Search shows is_tracked and Recommended excludes tracked bills;
        // drop both caches so neither goes stale.
        queryClient.invalidateQueries({ queryKey: ['bills', 'search'] });
        queryClient.invalidateQueries({ queryKey: ['recommendations'] });
        forgetCommunity(queryClient);

        // Tags are tenant-scoped, so only fetch them when in an org context.
        // Public users have no tenant — dereferencing activeTenant here used to
        // throw, which was caught below and misreported the successful track as
        // a failure ("Bill URL not found or already tracked").
        if (activeTenant) {
          console.log('Fetching tags for newly tracked bill...');
          const tags = await getBillTagsAction({ billId: trackedBill.id, tenantId: activeTenant.tenantId });
          updateBill(trackedBill.id, { tags });
        }

        toast({
          title: 'Bill tracked',
          description: 'The bill was successfully added to your tracked list.',
        });
        return true;
      }
      return false;
    } catch (err) {
      console.error('Error tracking bill:', err);
      return false;
    }
  }

  /**
   * Handles the untracking of a bill by the current user. Calls unadoptBill service and updates the global bills state on success.
   * @param billId - The ID of the bill to untrack.
   * @returns A boolean indicating whether the untracking was successful.
   */
  const handleUntrackBill = useCallback(async (billId: string, options?: { suppressToast?: boolean; keepInList?: boolean }) => {
    if (!user) return false;
    try {
      await data.bills.untrack({ billId, tenantId: activeTenant?.tenantId });
      if (options?.keepInList) {
        setBills((prev) =>
          prev.map((bill) => {
            if (bill.id !== billId) return bill;
            const trackedBy = bill.tracked_by?.filter((tracker) => tracker.id !== user.id) ?? [];
            const trackedCount = Math.max(0, (bill.tracked_count ?? trackedBy.length + 1) - 1);
            return {
              ...bill,
              tracked_by: trackedBy,
              tracked_count: trackedCount,
            };
          })
        );
      } else {
        // Remove the bill from the local state
        setBills(prev => prev.filter(bill => bill.id !== billId));
      }
      // Search results are cached with is_tracked:true for this bill; without
      // this, Search keeps showing it as Tracked until the cache goes stale.
      queryClient.invalidateQueries({ queryKey: ['bills', 'search'] });
      // Untracked bills become eligible for Recommended again.
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      forgetCommunity(queryClient);
      if (!options?.suppressToast) {
        toast({
          title: 'Bill removed',
          description: 'The bill was successfully removed from your tracked list.',
        });
      }
      return true;
    } catch (err) {
      console.error('Error untracking bill:', err);
      return false;
    }
  }, [setBills, toast, user, activeTenant?.tenantId, queryClient]);

  /**
   * Handles assigning a bill to another user. Only admins and supervisors can use this.
   * @param targetUserId - The ID of the user to assign the bill to.
   * @param billUrl - The URL of the bill to assign.
   * @returns A boolean indicating whether the assignment was successful.
   */
  const handleAssignBill = async (targetUserId: string, bill: Bill) => {
    if (!user) return null;
    try {
      const tracker = await assignBillAction({ targetUserId, bill, tenantId: activeTenant?.tenantId });
      if (tracker) {
        console.log('Bill assigned successfully');
        toast({
          title: 'Bill assigned',
          description: 'The bill was successfully assigned to the user.',
        });
        setBills((prev) =>
          prev.map((existing) => {
            if (existing.id !== bill.id) return existing;
            const trackedBy = existing.tracked_by ? [...existing.tracked_by] : [];
            if (!trackedBy.find((item) => item.id === tracker.id)) {
              trackedBy.unshift(tracker);
            }
            const trackedCount = (existing.tracked_count ?? trackedBy.length) + 1;
            return { ...existing, tracked_by: trackedBy, tracked_count: trackedCount };
          })
        );
        return true;
      }

      return false;
    } catch (err: any) {
      console.error('Error assigning bill:', err);
      toast({
        title: 'Assignment failed',
        description: err?.message || 'Failed to assign the bill. Please try again.',
        variant: 'destructive',
      });
      return false;
    }
  };

  const handleUnassignBill = async (targetUserId: string, bill: Bill) => {
    if (!user) return null;
    try {
      const success = await unassignBillAction({ targetUserId, billId: bill.id, tenantId: activeTenant?.tenantId });
      if (success) {
        toast({
          title: 'Bill unassigned',
          description: 'The bill was successfully unassigned.',
        });
        setBills((prev) =>
          prev.map((existing) => {
            if (existing.id !== bill.id) return existing;
            const trackedBy = existing.tracked_by?.filter((item) => item.id !== targetUserId) ?? [];
            const trackedCount = Math.max(0, (existing.tracked_count ?? trackedBy.length + 1) - 1);
            return { ...existing, tracked_by: trackedBy, tracked_count: trackedCount };
          })
        );
        return true;
      }
      return false;
    } catch (err: any) {
      console.error('Error unassigning bill:', err);
      toast({
        title: 'Unassign failed',
        description: err?.message || 'Failed to unassign the bill. Please try again.',
        variant: 'destructive',
      });
      return false;
    }
  };

  return {
    error,
    trackBill: handleTrackBill,
    untrackBill: handleUntrackBill,
    assignBill: handleAssignBill,
    unassignBill: handleUnassignBill,
  };
}
