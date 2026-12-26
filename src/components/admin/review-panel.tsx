'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useBills } from '@/hooks/contexts/bills-context';
import { useBillDialogParam } from '@/hooks/use-bill-dialog-param';
import { useHeldLoading } from '@/hooks/use-held-loading';
import type { AdminData } from '@/hooks/use-query-admin';
import { toast } from '@/hooks/use-toast';
import { plainNumber } from '@/lib/bills/companions';
import { stageLabel } from '@/lib/bills/kanban-columns';
import { formatBillHeadline, formatRelativeDate } from '@/lib/core/utils';
import { data } from '@/lib/data-client';
import type { TempBill } from '@/types/legislation';
import { EmptyNote, LIST, ListBones } from './admin-parts';

/** Status changes workers asked for, each with a yes or a no. */
export function ReviewPanel({ proposals, loading, admin }: { proposals: TempBill[]; loading: boolean; admin: AdminData }) {
  const { refreshBills, refreshProposals } = useBills();
  const { open: openBill } = useBillDialogParam();
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  // Only the first load: a decision reloads the board behind this list.
  const showBones = useHeldLoading(loading && proposals.length === 0 && busy.size === 0);

  const decide = async (proposal: TempBill, action: 'approve' | 'reject') => {
    const id = proposal.proposalId!;
    const number = plainNumber(proposal.bill_number ?? 'The bill');
    setBusy((prev) => new Set(prev).add(id));
    try {
      await data.proposals.decide({ proposalId: id, action, tenantId: admin.tenantId });
      toast(action === 'approve'
        ? { title: `${number} moved to ${stageLabel(proposal.proposed_status)}` }
        : { title: `${number} stays where it is` });
    } catch {
      toast({ title: `${number} wasn’t changed`, description: 'Someone may have answered this already. Please try again.', variant: 'destructive' });
    }
    // Either way, show what is still waiting, and the board as it is now.
    await refreshProposals();
    setBusy((prev) => { const next = new Set(prev); next.delete(id); return next; });
    if (action === 'approve') { refreshBills(); admin.refresh(); }
  };

  if (showBones) return <div aria-busy="true"><ListBones rows={3} /></div>;
  if (proposals.length === 0) {
    return <EmptyNote title="Nothing to review">When a worker asks to move a bill to another stage, you’ll approve it here.</EmptyNote>;
  }
  return (
    <ul className={LIST}>
      {proposals.map((proposal) => {
        const by = proposal.proposed_by;
        const headline = formatBillHeadline({ bill_title: proposal.bill_title ?? '' });
        const number = plainNumber(proposal.bill_number ?? '');
        const waiting = busy.has(proposal.proposalId!);
        return (
          <li key={proposal.proposalId} className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:gap-8 md:px-5">
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => openBill(proposal.bill_id ?? proposal.id)}
                className="group flex max-w-full items-baseline gap-2.5 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="docket shrink-0 text-[15px] text-ulu">{number}</span>
                {headline && <span className="line-clamp-2 font-display text-base font-bold leading-[21px] tracking-[-0.01em] group-hover:underline">{headline}</span>}
              </button>
              <p className="mt-1.5 text-[15px] leading-[22px]">
                {by?.username ?? by?.email ?? 'Someone'} asked to move this from <strong>{stageLabel(proposal.current_status)}</strong> to <strong>{stageLabel(proposal.proposed_status)}</strong>
                {by?.at && <span className="whitespace-nowrap text-ink-muted"> · {formatRelativeDate(by.at)}</span>}
              </p>
              {by?.note && <p className="mt-1 break-words text-sm leading-5 text-ink-muted">“{by.note}”</p>}
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2">
              <Button variant="outline" className="max-md:h-11" disabled={waiting} onClick={() => decide(proposal, 'reject')} aria-label={`Reject moving ${number}`}>Reject</Button>
              <Button className="max-md:h-11" disabled={waiting} onClick={() => decide(proposal, 'approve')} aria-label={`Approve moving ${number}`}>Approve</Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
