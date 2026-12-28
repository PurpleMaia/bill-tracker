import Link from 'next/link';
import { billStatusPhrase, billTone, spacedNumber, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { getContactStage } from '@/lib/legislators/contact-stage';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { safeReturnPath } from '@/lib/auth/return-path';
import type { LoginIntentKind, parseLoginIntent } from '@/lib/auth/login-intent';

export const LOGIN_REASON: Record<LoginIntentKind, {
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

/** Why the login page is asking: what they pressed, on which bill, and the way back to it. */
export function LoginReason({ intent }: { intent: NonNullable<ReturnType<typeof parseLoginIntent>> }) {
  const { bill, kind, from } = intent;
  const number = spacedNumber(bill.bill_number);
  const reason = LOGIN_REASON[kind];
  const where = { bill_number: bill.bill_number, status: bill.current_bill_status, dead: bill.dead ?? false };
  const tone = TONE_CLASS[billTone(where)];
  const stage = getContactStage({
    status: bill.current_bill_status ?? '',
    dead: where.dead,
    latestStatusText: bill.latest_update?.statustext ?? null,
  });
  const headline = formatBillHeadline({ nickname: bill.nickname ?? null, bill_title: bill.bill_title ?? null });
  return (
    <div className="mb-6">
      <Link href={safeReturnPath(from)} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        Back
      </Link>
      <h1 className="mt-3 text-2xl leading-8">{reason.title(number, stage === 'governor' || stage === 'intentToVeto')}</h1>
      <p className="mt-1 text-sm">{reason.after(number)}</p>
      {bill.current_bill_status && (
        <div className="mt-4 overflow-hidden rounded-lg border">
          <div className={cn('flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2', tone.bg)}>
            <span className="docket text-[15px]">{number}</span>
            <span className={cn('text-sm font-bold', tone.text)}>
              {billStatusPhrase(where, bill.latest_update?.statustext, new Date())}
            </span>
          </div>
          {headline && <p className="px-3 py-2 text-sm font-semibold">{headline}</p>}
        </div>
      )}
    </div>
  );
}
