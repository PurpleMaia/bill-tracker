'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { LoginLink } from '@/components/auth/login-link';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { draftSuffix, plainNumber } from '@/lib/bills/companions';
import { billStatusPhrase, billTone, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { APPEAR } from '@/lib/core/motion';
import { cn, formatBillHeadline } from '@/lib/core/utils';

// Shared by the row and its bones, so a loaded list lands exactly on them.
const ROW = 'relative grid overflow-hidden rounded-xl border bg-paper-raised md:grid-cols-[190px_minmax(0,1fr)_auto]';
const AT = 'min-w-0 px-4 py-3';
const WHAT = 'min-w-0 px-4 pt-3 md:pb-3';
const GO = 'flex items-center gap-1 px-4 pb-4 pt-3 md:w-[214px] md:flex-col md:justify-center md:py-3';

/** The bill fields a row shows. */
export interface RowBill {
  number: string;
  /** Its drafts ("HD1"), when known. */
  drafts?: string;
  title: string | null;
  nickname: string | null;
  status: string | null;
  dead: boolean;
  latestStatusText: string | null;
}

/**
 * One bill to act on, in the shape of a Find Bills card: where it stands on the
 * left, what it is, and the one thing to do. The action's link covers the row.
 */
export function ActionRow({ bill, action, children, tools, menu }: {
  bill: RowBill;
  action: { href: string; label: string; variant: 'act' | 'act-outline' | 'outline' };
  /** What to know before acting. */
  children: ReactNode;
  /** Quieter controls beside the action, kept above the row's link. */
  tools?: ReactNode;
  /** A ⋮ menu, beside the action at every width. */
  menu?: ReactNode;
}) {
  const [opening, setOpening] = useState(false);
  const where = { bill_number: bill.number, status: bill.status, dead: bill.dead };
  const tone = TONE_CLASS[billTone(where)];
  const drafts = bill.drafts || draftSuffix(bill.number);
  return (
    <li className={cn(ROW, 'transition-colors duration-100 focus-within:border-rule-strong hover:border-rule-strong')}>
      <div className={cn(AT, tone.bg)}>
        <p className="docket truncate text-[15px] leading-5">
          {plainNumber(bill.number)}
          {drafts && <span className="ml-1.5 text-[13px] tracking-normal">{drafts}</span>}
        </p>
        <p className={cn('mt-0.5 text-sm font-bold', tone.text)}>
          {billStatusPhrase(where, bill.latestStatusText, new Date())}
        </p>
      </div>
      <div className={WHAT}>
        <h3 className="font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]">
          {formatBillHeadline({ nickname: bill.nickname, bill_title: bill.title }) ?? bill.number}
        </h3>
        <div className="mt-1 space-y-1 text-sm">{children}</div>
      </div>
      <div className={cn(GO, menu && 'md:flex-row')}>
        <Button asChild variant={action.variant} size="sm" className={cn('flex-1 max-md:h-10', !menu && 'md:w-full md:flex-none')}>
          <Link
            href={action.href}
            aria-busy={opening}
            onClick={(e) => {
              // A new tab leaves this page as it is.
              if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) setOpening(true);
            }}
            className="after:absolute after:inset-0"
          >
            {opening ? 'Opening…' : action.label}
            <span className="sr-only"> for {bill.number}</span>
          </Link>
        </Button>
        {(tools || menu) && <div className="relative z-10 shrink-0">{tools ?? menu}</div>}
      </div>
    </li>
  );
}

/** Rows that wait on the same thing. The heading says it once, so the rows don't have to. */
export function RowGroup({ title, count, note, children }: { title: string; count: number; note?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-display text-lg font-bold tracking-[-0.01em]">
        {title} <span className="font-sans text-sm font-medium tracking-normal text-muted-foreground">{count}</span>
      </h2>
      {note && <p className="text-sm">{note}</p>}
      <ul className="mt-2.5 space-y-2.5">{children}</ul>
    </section>
  );
}

export function RowBones() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-2.5">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={ROW}>
          <Bones className={cn(AT, 'bg-paper')}>
            <Bone className="my-1 h-3 w-[72px]" />
            <Bone className="mb-1 mt-2.5 h-3 w-[120px]" />
          </Bones>
          <Bones className={WHAT}>
            <Bone className="my-[3px] h-4 w-[150px]" />
            <Bone className="mt-3 h-3 w-[92%]" />
            <Bone className="mb-1 mt-3 h-3 w-[60%]" />
          </Bones>
          <Bones className={GO}>
            <Bone className="h-9 w-full rounded-md" />
          </Bones>
        </div>
      ))}
    </div>
  );
}

/** Nothing here, and what to do about it. */
export function EmptyNote({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border bg-card px-6 py-10 text-center">
      <h2 className="font-display text-lg font-bold tracking-[-0.01em]">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Both lists belong to an account, so signed-out visitors see what they would get. */
export function TakeActionLogin({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center p-4">
      <div className={cn('max-w-md rounded-xl border bg-card p-6 text-center', APPEAR)}>
        <Lock className="mx-auto mb-3 h-6 w-6 text-primary" aria-hidden="true" />
        <h1 className="font-display text-xl font-extrabold tracking-[-0.01em]">{title}</h1>
        <p className="mt-1 text-sm">{children}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button asChild variant="outline"><Link href="/guide">Read the quick guide</Link></Button>
          <Button asChild><LoginLink>Log in</LoginLink></Button>
        </div>
      </div>
    </div>
  );
}
