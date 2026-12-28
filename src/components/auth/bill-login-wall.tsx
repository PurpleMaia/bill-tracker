'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { spacedNumber } from '@/lib/bills/bill-status-line';
import { trackTarget, type TrackTarget } from '@/lib/bills/track-target';
import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { data } from '@/lib/data-client';
import { LoginLink } from './login-link';

/** A bill's testimony or contact page, opened signed out (a shared link, or a session that ended). */
export function BillLoginWall({ billId, kind, onBack, children }: {
  billId: string;
  kind: 'testimony' | 'contact';
  onBack: () => void;
  children: ReactNode;
}) {
  const [bill, setBill] = useState<TrackTarget | null>(null);
  useEffect(() => {
    let cancelled = false;
    data.bills
      .getBillDetails({ billId })
      .then((details) => {
        if (cancelled) return;
        const [latest] = [...(details.updates ?? [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setBill(trackTarget({ ...details, latest_update: latest ?? null }));
      })
      .catch(() => {}); // Only its name is missing.
    return () => {
      cancelled = true;
    };
  }, [billId]);

  const number = bill && spacedNumber(bill.bill_number);
  return (
    <div className="flex h-dvh items-center justify-center p-4">
      <div className={cn('max-w-sm rounded-xl border bg-card p-6 text-center', APPEAR)}>
        <h1 className="mb-1 font-display text-xl font-extrabold tracking-[-0.01em]">
          {kind === 'testimony' ? 'Log in to write testimony' : 'Log in to contact legislators'}
          {number && (kind === 'testimony' ? ` on ${number}` : ` about ${number}`)}
        </h1>
        <p className="mb-4 text-sm text-muted-foreground">{children}</p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" onClick={onBack}>Back</Button>
          <Button asChild>
            <LoginLink intent={bill ? { kind, bill } : undefined}>Log in</LoginLink>
          </Button>
        </div>
      </div>
    </div>
  );
}
