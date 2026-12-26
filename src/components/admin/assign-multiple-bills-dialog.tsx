'use client';

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Skeleton } from '@/components/ui/skeleton';
import { Check, X } from 'lucide-react';
import { Bill } from '@/types/legislation';
import { formatBillStatusName } from '@/lib/core/utils';
import { assignMultipleBillsToUsers } from '@/app/actions/admin';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useToast } from '@/hooks/use-toast';

interface User {
  id: string;
  username: string;
  email: string;
  role: string;
}

interface AssignMultipleBillsDialogProps {
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function AssignMultipleBillsDialog({ trigger, onSuccess }: AssignMultipleBillsDialogProps) {
  const { activeTenant } = useAuth();
  const tenantId = activeTenant?.tenantId;
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isLoadingBills, setIsLoadingBills] = useState(false);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);

  const [allBills, setAllBills] = useState<Bill[]>([]);
  const [filteredBills, setFilteredBills] = useState<Bill[]>([]);
  const [selectedBillIds, setSelectedBillIds] = useState<Set<string>>(new Set());

  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());

  const [searchQuery, setSearchQuery] = useState('');

  // Fetch bills when dialog opens
  useEffect(() => {
    if (isOpen) {
      setLoadFailed(false);
      fetchBills();
      fetchUsers();
    } else {
      // Reset state when dialog closes
      setSelectedBillIds(new Set());
      setSelectedUserIds(new Set());
      setSearchQuery('');
    }
  }, [isOpen]);

  // Filter bills based on search query
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredBills(allBills);
      return;
    }

    const lowerQuery = searchQuery.toLowerCase();
    const filtered = allBills.filter(bill =>
      bill.bill_number.toLowerCase().includes(lowerQuery) ||
      bill.bill_title.toLowerCase().includes(lowerQuery) ||
      bill.description.toLowerCase().includes(lowerQuery)
    );
    setFilteredBills(filtered);
  }, [searchQuery, allBills]);

  const fetchBills = async () => {
    setIsLoadingBills(true);
    try {
      const { getAssignableBills } = await import('@/app/actions/admin');
      const result = await getAssignableBills(tenantId);
      if (!result.success || !result.data) throw new Error(result.error);
      setAllBills(result.data);
      setFilteredBills(result.data);
    } catch (error) {
      console.error('Error fetching bills:', error);
      setLoadFailed(true);
    } finally {
      setIsLoadingBills(false);
    }
  };

  const fetchUsers = async () => {
    setIsLoadingUsers(true);
    try {
      const { getAllAccounts } = await import('@/app/actions/admin');
      const result = await getAllAccounts(tenantId);
      if (!result.success || !result.data) throw new Error(result.error);
      setAllUsers(result.data.map((u) => ({ ...u, role: u.role ?? 'user' })));
    } catch (error) {
      console.error('Error fetching users:', error);
      setLoadFailed(true);
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const toggleBillSelection = (billId: string) => {
    const newSelection = new Set(selectedBillIds);
    if (newSelection.has(billId)) {
      newSelection.delete(billId);
    } else {
      newSelection.add(billId);
    }
    setSelectedBillIds(newSelection);
  };

  const toggleUserSelection = (userId: string) => {
    const newSelection = new Set(selectedUserIds);
    if (newSelection.has(userId)) {
      newSelection.delete(userId);
    } else {
      newSelection.add(userId);
    }
    setSelectedUserIds(newSelection);
  };

  const handleAssign = async () => {
    if (selectedBillIds.size === 0 || selectedUserIds.size === 0) {
      return;
    }

    setIsAssigning(true);
    try {
      const result = await assignMultipleBillsToUsers(
        Array.from(selectedBillIds),
        Array.from(selectedUserIds),
        tenantId
      );

      if (result.success) {
        const added = result.data?.assignmentsCreated ?? 0;
        toast({ title: added === 0 ? 'They already track those bills' : `${added} ${added === 1 ? 'assignment' : 'assignments'} added` });
        setIsOpen(false);
        if (onSuccess) {
          onSuccess();
        }
      } else {
        toast({ variant: 'destructive', title: 'Bills not assigned', description: result.error });
      }
    } catch (error) {
      console.error('Error assigning bills:', error);
      toast({ variant: 'destructive', title: 'Bills not assigned', description: 'Please try again.' });
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button>
            Assign Bills to Users
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="md:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Assign Bills to Users</DialogTitle>
          <DialogDescription>
            Choose bills, then who should track them
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Left Column: Bills Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Select Bills</h3>
              <Badge variant="secondary">
                {selectedBillIds.size} selected
              </Badge>
            </div>

            {isLoadingBills ? (
              <Skeleton className="h-[400px] w-full" />
            ) : (
              <Command className="h-auto rounded-lg border">
                <CommandInput
                  placeholder="Search by bill number, title..."
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                />
                <CommandList>
                  <CommandEmpty>No bills found.</CommandEmpty>
                  <CommandGroup>
                    <ScrollArea className="h-56 md:h-[400px]">
                      {filteredBills.map((bill) => (
                        <CommandItem
                          key={bill.id}
                          onSelect={() => toggleBillSelection(bill.id)}
                          className="flex items-start gap-2 cursor-pointer py-3"
                        >
                          <Checkbox
                            checked={selectedBillIds.has(bill.id)}
                            onCheckedChange={() => toggleBillSelection(bill.id)}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm">{bill.bill_number}</span>
                              <Badge variant="outline" className="text-xs">
                                {formatBillStatusName(bill.current_bill_status)}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {bill.bill_title}
                            </p>
                          </div>
                        </CommandItem>
                      ))}
                    </ScrollArea>
                  </CommandGroup>
                </CommandList>
              </Command>
            )}
          </div>

          {/* Right Column: Users Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Assign To</h3>
              <Badge variant="secondary">
                {selectedUserIds.size} selected
              </Badge>
            </div>

            {isLoadingUsers ? (
              <Skeleton className="h-[400px] w-full" />
            ) : (
              <div className="border rounded-lg">
                <ScrollArea className="h-56 p-2 md:h-[450px]">
                  <div className="space-y-2">
                    {allUsers.length === 0 ? (
                      <p className="text-center text-sm text-muted-foreground py-8">
                        {loadFailed ? 'Could not load people. Close this and try again.' : 'No one to assign to yet.'}
                      </p>
                    ) : (
                      allUsers.map((user) => (
                        <div
                          key={user.id}
                          onClick={() => toggleUserSelection(user.id)}
                          className="flex items-start gap-2 p-3 rounded-md hover:bg-muted cursor-pointer border"
                        >
                          <Checkbox
                            checked={selectedUserIds.has(user.id)}
                            onCheckedChange={() => toggleUserSelection(user.id)}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm">{user.username}</span>
                              <Badge variant="secondary" className="capitalize">
                                {user.role}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">{user.email}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div className="text-sm text-muted-foreground">
            {selectedBillIds.size > 0 && selectedUserIds.size > 0 && (
              <span>
                Assigning {selectedBillIds.size} bill{selectedBillIds.size !== 1 ? 's' : ''} to{' '}
                {selectedUserIds.size} user{selectedUserIds.size !== 1 ? 's' : ''}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setIsOpen(false)}
              disabled={isAssigning}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAssign}
              disabled={isAssigning || selectedBillIds.size === 0 || selectedUserIds.size === 0}
            >
              {isAssigning ? 'Assigning...' : 'Assign Bills'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
