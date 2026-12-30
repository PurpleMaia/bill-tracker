import Link from 'next/link';
import { billStatusPhrase, billTone, spacedNumber, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { getContactStage } from '@/lib/legislators/contact-stage';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { safeReturnPath } from '@/lib/auth/return-path';
import type { BillIntentKind, LoginIntent, StoredIntent } from '@/lib/auth/login-intent';

const BILL_REASON: Record<BillIntentKind, {
  title: (number: string, toGovernor: boolean) => string;
  /** What happens once they are in. */
  after: (number: string) => string;
  button: string;
}> = {
  track: {
    title: (number) => `Log in to track ${number}`,
    after: (number) => `We’ll add ${number} to your board and bring you back.`,
    button: 'Log in and track',
  },
  testimony: {
    title: (number) => `Log in to write testimony on ${number}`,
    after: () => 'Your draft is saved to your account, and opens once you’re in.',
    button: 'Log in and start writing',
  },
  contact: {
    title: (number, toGovernor) => `Log in to contact ${toGovernor ? 'the Governor' : 'legislators'} about ${number}`,
    after: () => 'Your message is ready to send once you’re in.',
    button: 'Log in and continue',
  },
};

/** What logging in will finish, and the button that says so. */
export function loginOutcome(intent: LoginIntent): { after: string; button: string } {
  if (intent.kind === 'follow') {
    return { after: 'You’ll be following them once you’re in, and back on this page.', button: 'Log in and follow' };
  }
  const { after, button } = BILL_REASON[intent.kind];
  return { after: after(spacedNumber(intent.bill.bill_number)), button };
}

/** Why the login page is asking: what they pressed, on which bill or organization, and the way back to it. */
export function LoginReason({ intent }: { intent: StoredIntent }) {
  return (
    <div className="mb-6">
      <Link href={safeReturnPath(intent.from)} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        Back
      </Link>
      {intent.kind === 'follow' ? (
        <h1 className="mt-3 text-2xl leading-8">Log in to follow {intent.org.name}</h1>
      ) : (
        <BillTitle intent={intent} />
      )}
      <p className="mt-1 text-sm">{loginOutcome(intent).after}</p>
      {intent.kind !== 'follow' && <BillStrip bill={intent.bill} />}
    </div>
  );
}

type BillIntent = Exclude<LoginIntent, { kind: 'follow' }>;

function BillTitle({ intent: { kind, bill } }: { intent: BillIntent }) {
  const stage = getContactStage({
    status: bill.current_bill_status ?? '',
    dead: bill.dead ?? false,
    latestStatusText: bill.latest_update?.statustext ?? null,
  });
  return (
    <h1 className="mt-3 text-2xl leading-8">
      {BILL_REASON[kind].title(spacedNumber(bill.bill_number), stage === 'governor' || stage === 'intentToVeto')}
    </h1>
  );
}

function BillStrip({ bill }: { bill: BillIntent['bill'] }) {
  if (!bill.current_bill_status) return null;
  const where = { bill_number: bill.bill_number, status: bill.current_bill_status, dead: bill.dead ?? false };
  const tone = TONE_CLASS[billTone(where)];
  const headline = formatBillHeadline({ nickname: bill.nickname ?? null, bill_title: bill.bill_title ?? null });
  return (
    <div className="mt-4 overflow-hidden rounded-lg border">
      <div className={cn('flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2', tone.bg)}>
        <span className="docket text-[15px]">{spacedNumber(bill.bill_number)}</span>
        <span className={cn('text-sm font-bold', tone.text)}>
          {billStatusPhrase(where, bill.latest_update?.statustext, new Date())}
        </span>
      </div>
      {headline && <p className="px-3 py-2 text-sm font-semibold">{headline}</p>}
    </div>
  );
}
