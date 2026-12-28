import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { useContacts } from '@/hooks/use-contacts';

/** Longest a list waits for logged contacts once its bills are here. */
const CONTACTS_WAIT_MS = 2000;

/**
 * Whether the tracker is still loading. Logged contacts decide which bills get a
 * "Contact legislator" step, so wait for them too, or those bills would grow a
 * moment after they show. Not for long, and not when they fail: the bills are
 * what people came for.
 */
export function useBoardLoading(needsContacts: boolean): boolean {
  const { user } = useAuth();
  const { loadingBills } = useBills();
  const contacts = useContacts();
  const [waitedEnough, setWaitedEnough] = useState(false);
  useEffect(() => {
    if (loadingBills) return;
    const t = setTimeout(() => setWaitedEnough(true), CONTACTS_WAIT_MS);
    return () => clearTimeout(t);
  }, [loadingBills]);
  const contactsPending = needsContacts && !!user && contacts.items === null && !contacts.error;
  return loadingBills || (contactsPending && !waitedEnough);
}
