'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBillDialogParam } from '@/hooks/use-bill-dialog-param';
import { BILL_ORG_PARAM, BILL_TAB_PARAM, parseBillTab } from '@/lib/bills/bill-dialog-url';
import { BillDetailsDialog, type BillDetailsDialogProps } from './bill-details-dialog';

type UrlBillDetailsDialogProps = Omit<BillDetailsDialogProps, 'billID' | 'isOpen' | 'onClose' | 'returnTo' | 'initialTab'>;

/**
 * BillDetailsDialog driven by the `?bill=<id>` URL param (see useBillDialogParam).
 * Hosts open a bill with `useBillDialogParam().open(id)` and render this once;
 * the Contact / Testimony links get this page (dialog open) as their return path.
 */
export function UrlBillDetailsDialog(props: UrlBillDetailsDialogProps) {
  const { billId, close } = useBillDialogParam();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  // `?billTab=comments` (notification links) opens straight onto that tab.
  const initialTab = parseBillTab(searchParams.get(BILL_TAB_PARAM));

  // `?billOrg=<tenantId>` (notification links): show the bill in that org, so
  // its comment thread is the one the notification was about. Only an org the
  // user belongs to is honored (the server checks membership on every read
  // anyway), and only once per link, so switching orgs afterwards still sticks.
  const { activeTenant, memberships, setActiveTenant } = useAuth();
  const billOrg = searchParams.get(BILL_ORG_PARAM);
  const appliedOrgLink = useRef<string | null>(null);
  useEffect(() => {
    if (!billId || !billOrg) return;
    const key = `${billId}:${billOrg}`;
    if (appliedOrgLink.current === key) return;
    if (!memberships.some((m) => m.tenantId === billOrg)) return;
    appliedOrgLink.current = key;
    if (activeTenant?.tenantId !== billOrg) setActiveTenant(billOrg);
  }, [billId, billOrg, memberships, activeTenant?.tenantId, setActiveTenant]);

  return (
    <BillDetailsDialog
      {...props}
      billID={billId}
      isOpen={billId !== null}
      onClose={close}
      returnTo={pathname + (search ? `?${search}` : '')}
      initialTab={initialTab ?? undefined}
    />
  );
}
