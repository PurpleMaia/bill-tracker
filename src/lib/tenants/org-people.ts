// PURE: who is in an organization, who is invited, and who has which bill, for
// the Admin page.
import { billTone } from '@/lib/bills/bill-status-line';
import type { BillWithInterns, Intern } from '@/types/admin';

export interface OrgInvite {
  id: string;
  email: string;
  token: string;
  status: string;
  expires_at: string;
  created_at: string;
  invited_by_username: string;
}

export type InviteState = 'waiting' | 'expired' | 'declined';

/**
 * The invites still worth showing: the newest for each address, unless that
 * person has joined or the invite was taken back.
 */
export function openInvites(
  invites: readonly OrgInvite[],
  memberEmails: readonly string[],
  now: Date,
): (OrgInvite & { state: InviteState })[] {
  const done = new Set(memberEmails.map((email) => email.toLowerCase()));
  const newest = [...invites].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const open: (OrgInvite & { state: InviteState })[] = [];
  for (const invite of newest) {
    const email = invite.email.toLowerCase();
    if (done.has(email)) continue;
    done.add(email);
    if (invite.status === 'declined') open.push({ ...invite, state: 'declined' });
    else if (invite.status === 'pending') {
      open.push({ ...invite, state: Date.parse(invite.expires_at) > now.getTime() ? 'waiting' : 'expired' });
    }
  }
  return open;
}

/** "expires in 5 hours", "expires in 2 days". */
export function expiresIn(expiresAt: string, now: Date): string {
  const hours = Math.max(1, Math.round((Date.parse(expiresAt) - now.getTime()) / 3_600_000));
  const [n, unit] = hours < 24 ? [hours, 'hour'] : [Math.round(hours / 24), 'day'];
  return `expires in ${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** The people on a bill who are still in the organization. */
export function currentTrackers(bill: Pick<BillWithInterns, 'tracked_by'>): Intern[] {
  return bill.tracked_by.filter((person) => person.is_member !== false);
}

type BillState = Pick<BillWithInterns, 'bill_number' | 'dead' | 'current_status'>;

/** Failed, vetoed or signed into law: there is nothing left to assign. */
export function isOver(bill: BillState): boolean {
  const tone = billTone({ status: bill.current_status, dead: bill.dead, companion: null });
  return tone === 'failed' || tone === 'vetoed' || tone === 'law';
}

/** A bill still moving that no one in the organization has. */
export function needsSomeone(bill: BillState & Pick<BillWithInterns, 'tracked_by'>): boolean {
  return !isOver(bill) && currentTrackers(bill).length === 0;
}

/** Bills that need someone first, then by number, then the ones that are over. */
export function orderForAssigning<T extends BillState & Pick<BillWithInterns, 'tracked_by'>>(bills: readonly T[]): T[] {
  const group = (bill: T) => (isOver(bill) ? 2 : needsSomeone(bill) ? 0 : 1);
  return [...bills].sort(
    (a, b) => group(a) - group(b) || (a.bill_number ?? '').localeCompare(b.bill_number ?? '', undefined, { numeric: true }),
  );
}

/** Bills still moving that would be left with no one if this person went. */
export function onlyTrackedBy<T extends BillState & Pick<BillWithInterns, 'tracked_by'>>(bills: readonly T[], userId: string): T[] {
  return bills.filter((bill) => {
    const people = currentTrackers(bill);
    return !isOver(bill) && people.length === 1 && people[0].id === userId;
  });
}
