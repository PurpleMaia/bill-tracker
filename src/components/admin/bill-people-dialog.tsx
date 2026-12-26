'use client';

import { useEffect, useState } from 'react';
import { assignMultipleBillsToUsers, removeBillFromIntern } from '@/app/actions/admin';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useBills } from '@/hooks/contexts/bills-context';
import type { AdminData } from '@/hooks/use-query-admin';
import { toast } from '@/hooks/use-toast';
import { plainNumber } from '@/lib/bills/companions';
import { formatBillHeadline } from '@/lib/core/utils';
import { currentTrackers } from '@/lib/tenants/org-people';
import type { BillWithInterns } from '@/types/admin';
import { PersonCheck } from './admin-parts';

/** Who has one bill: tick people on or off, then save. */
export function BillPeopleDialog({ admin, bill, onClose }: { admin: AdminData; bill: BillWithInterns | null; onClose: () => void }) {
  const { refreshBills } = useBills();
  // Kept while the dialog fades out, so it doesn't empty first.
  const [shown, setShown] = useState<BillWithInterns | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!bill) return;
    setShown(bill);
    setPicked(currentTrackers(bill).map((p) => p.id));
  }, [bill]);

  if (!shown) return null;
  const number = plainNumber(shown.bill_number ?? '');
  const before = currentTrackers(shown).map((p) => p.id);
  const added = picked.filter((id) => !before.includes(id));
  const removed = before.filter((id) => !picked.includes(id));
  // Someone who left still holds it on the board; otherwise the last person does.
  const comesOff = picked.length === 0 && before.length === shown.tracked_by.length && before.length > 0;

  const save = async () => {
    setSaving(true);
    const results = [
      ...(added.length > 0 ? [await assignMultipleBillsToUsers([shown.bill_id], added, admin.tenantId).catch(() => ({ success: false }))] : []),
      ...(await Promise.all(removed.map((id) => removeBillFromIntern(id, shown.bill_id, admin.tenantId).catch(() => ({ success: false }))))),
    ];
    const ok = results.every((r) => r.success);
    toast(ok
      ? { title: comesOff ? `${number} is off the board` : `Saved who has ${number}` }
      : { title: `Not everything was saved for ${number}`, description: 'Check who has it, then try again.', variant: 'destructive' });
    await admin.refresh();
    refreshBills();
    setSaving(false);
    onClose();
  };

  return (
    <Dialog open={bill !== null} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent className="md:max-w-md">
        <DialogHeader>
          <DialogTitle>Who has {number}?</DialogTitle>
          <DialogDescription className="line-clamp-2">{formatBillHeadline({ bill_title: shown.bill_title ?? '', nickname: shown.nickname })}</DialogDescription>
        </DialogHeader>
        <div>
          {admin.people.data?.map((person) => (
            <PersonCheck
              key={person.id}
              name={person.username}
              detail={person.role === 'admin' ? 'Admin' : 'Worker'}
              checked={picked.includes(person.id)}
              disabled={saving}
              onToggle={() => setPicked((prev) => (prev.includes(person.id) ? prev.filter((id) => id !== person.id) : [...prev, person.id]))}
            />
          ))}
        </div>
        {comesOff && <p className="rounded-md bg-lehua-100 px-3 py-2 text-sm text-lehua" role="status">With no one on it, {number} comes off your organization’s board.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant={comesOff ? 'destructive' : 'default'} onClick={save} disabled={saving || added.length + removed.length === 0}>
            {saving ? 'Saving…' : comesOff ? 'Take it off the board' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
