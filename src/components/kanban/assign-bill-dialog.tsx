'use client';

import React, { useMemo, useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Bone, Bones } from '@/components/ui/bone';
import { PersonCheck } from '@/components/admin/admin-parts';
import { plainNumber } from '@/lib/bills/companions';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useTrackedBills } from '@/hooks/use-tracked-bills';
import { UserPlus } from 'lucide-react';
import { getAssignableUsersAction } from '@/app/actions/bill-assignment';
import { Bill } from '@/types/legislation';

type AssignableUser = Awaited<ReturnType<typeof getAssignableUsersAction>>[number];

interface AssignBillDialogProps {
  bill: Bill
  /** Null for none: then `open` opens it. */
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function AssignBillDialog({ bill, trigger, open, onOpenChange }: AssignBillDialogProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const isOpen = open ?? ownOpen;
  const setIsOpen = onOpenChange ?? setOwnOpen;
  const [assignableUsers, setAssignableUsers] = useState<AssignableUser[]>([]);
  const [isFetchingUsers, setIsFetchingUsers] = useState(false);
  const [pendingUserIds, setPendingUserIds] = useState<Set<string>>(new Set());
  const { toast } = useToast();
  const { user, activeTenant } = useAuth();
  const { assignBill, unassignBill } = useTrackedBills();

  // Fetch assignable users when dialog opens
  useEffect(() => {
    const fetchUsers = async () => {
      if (!isOpen || !user) return;

      setIsFetchingUsers(true);
      try {
        const users = await getAssignableUsersAction({ tenantId: activeTenant?.tenantId });
        setAssignableUsers(users);
      } catch (error: any) {
        toast({
          title: 'Error',
          description: error?.message || 'Failed to load assignable users.',
          variant: 'destructive',
        });
      } finally {
        setIsFetchingUsers(false);
      }
    };

    fetchUsers();
  }, [isOpen, user, toast]);

  const assignedUserIds = useMemo(() => {
    return new Set(bill.tracked_by?.map((tracker) => tracker.id));
  }, [bill.tracked_by]);

  const handleToggleAssignment = async (userId: string, nextChecked: boolean) => {
    if (!user) {
      toast({
        title: 'Authentication Error',
        description: 'You must be logged in to assign bills.',
        variant: 'destructive',
      });
      return;
    }

    try {
      setPendingUserIds((prev) => new Set(prev).add(userId));
      if (nextChecked) {
        await assignBill(userId, bill);
      } else {
        await unassignBill(userId, bill);
      }
    } catch (error) {
      // Error toast is handled in the hook
      console.error('Error assigning bill:', error);
    } finally {
      setPendingUserIds((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      {trigger !== null && (
        <DialogTrigger asChild>
          {trigger || (
            <Button variant="outline" size="sm">
              <UserPlus className="h-4 w-4" />
              Assign
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="md:max-w-md">
        <DialogHeader>
          <DialogTitle>Who has {plainNumber(bill.bill_number)}?</DialogTitle>
          <DialogDescription className="line-clamp-2">{formatBillHeadline(bill)}</DialogDescription>
        </DialogHeader>
        <div aria-busy={isFetchingUsers}>
          {isFetchingUsers ? (
            <Bones>
              {['w-24', 'w-32', 'w-20'].map((width) => (
                <div key={width} className="flex h-11 items-center gap-3"><Bone className="h-4 w-4" /><Bone className={cn('h-4', width)} /></div>
              ))}
            </Bones>
          ) : assignableUsers.length === 0 ? (
            <p className="text-sm text-ink-muted">There is no one to assign bills to yet.</p>
          ) : (
            assignableUsers.map((person) => {
              const isChecked = assignedUserIds.has(person.id);
              return (
                <PersonCheck
                  key={person.id}
                  name={person.username || person.email || 'Unknown'}
                  detail={person.role === 'admin' ? 'Admin' : person.role === 'supervisor' ? 'Supervisor' : 'Worker'}
                  checked={isChecked}
                  disabled={pendingUserIds.has(person.id)}
                  onToggle={() => handleToggleAssignment(person.id, !isChecked)}
                />
              );
            })
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
