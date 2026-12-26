'use client';

import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { InviteUserPanel } from '@/components/auth/invite-user-dialog';
import { UrlBillDetailsDialog } from '@/components/kanban/url-bill-details-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { useAdminData } from '@/hooks/use-query-admin';
import { FADE_IN } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { AssignBillsDialog } from './assign-bills-dialog';
import { BillsPanel, NO_ONE } from './bills-panel';
import { PeoplePanel } from './people-panel';
import { ReviewPanel } from './review-panel';

type AdminTab = 'review' | 'people' | 'bills';

const PANEL = cn('mt-0 pt-5', FADE_IN);

/**
 * An organization admin's page: status changes waiting for a yes, who is in
 * the organization, and who has which bill. The tracker shows it to org admins
 * only, and every action behind it checks that again.
 */
export function AdminDashboard() {
  const { activeTenant } = useAuth();
  if (!activeTenant) return null;
  // Keyed: what was open or picked belongs to one organization.
  return <AdminPage key={activeTenant.tenantId} tenantId={activeTenant.tenantId} name={activeTenant.name} />;
}

function AdminPage({ tenantId, name }: { tenantId: string; name: string }) {
  const { tempBills, loadingBills } = useBills();
  const admin = useAdminData(tenantId);
  const waiting = tempBills.filter((t) => t.proposalId);
  // Land on what needs an answer; with nothing waiting, on the people.
  const [tab, setTab] = useState<AdminTab>(waiting.length > 0 || loadingBills ? 'review' : 'people');
  /** Whose bills the Bills tab shows: a user id, NO_ONE, or null for all. */
  const [person, setPerson] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  /** The bills ticked when the assign dialog opens; null while it is closed. */
  const [assigning, setAssigning] = useState<string[] | null>(null);

  const count = (n: number | undefined) =>
    n === undefined ? null : <span className="ml-1.5 text-[13px] font-medium tabular-nums text-ink-muted">{n}</span>;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-3 md:px-6 md:pt-5">
      <Tabs value={tab} onValueChange={(v) => setTab(v as AdminTab)}>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:min-h-[49px] md:border-b md:border-rule">
          <TabsList className="h-11 gap-6 max-md:w-full md:border-b-0">
            <TabsTrigger value="review" className="px-0 text-[15px]">
              To review
              {waiting.length > 0 && (
                <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ulu px-1.5 text-[13px] font-bold tabular-nums text-paper-raised">{waiting.length}</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="people" className="px-0 text-[15px]">People{count(admin.people.data?.length)}</TabsTrigger>
            <TabsTrigger value="bills" className="px-0 text-[15px]">Bills{count(admin.bills.data?.length)}</TabsTrigger>
          </TabsList>
          {tab === 'people' && (
            <Button className="max-md:h-11 max-md:w-full md:mb-2" onClick={() => setInviting(true)}><UserPlus aria-hidden="true" />Invite someone</Button>
          )}
          {tab === 'bills' && (
            <Button className="max-md:h-11 max-md:w-full md:mb-2" onClick={() => setAssigning([])}>Assign bills</Button>
          )}
        </div>
        <TabsContent value="review" className={PANEL}>
          <ReviewPanel proposals={waiting} loading={loadingBills} admin={admin} />
        </TabsContent>
        <TabsContent value="people" className={PANEL}>
          <PeoplePanel admin={admin} orgName={name} onShowBills={(userId) => { setPerson(userId); setTab('bills'); }} />
        </TabsContent>
        <TabsContent value="bills" className={PANEL}>
          <BillsPanel admin={admin} person={person} onPerson={setPerson} onAssign={(ids) => setAssigning(ids)} />
        </TabsContent>
      </Tabs>

      <Dialog open={inviting} onOpenChange={setInviting}>
        <DialogContent className="md:max-w-md">
          <DialogHeader><DialogTitle>Invite someone</DialogTitle></DialogHeader>
          <InviteUserPanel onInvited={() => setInviting(false)} />
        </DialogContent>
      </Dialog>
      <AssignBillsDialog
        admin={admin}
        selected={assigning}
        onClose={() => setAssigning(null)}
        onDone={() => { if (person === NO_ONE) setPerson(null); }}
      />
      <UrlBillDetailsDialog allowBoardRemoval />
    </div>
  );
}
