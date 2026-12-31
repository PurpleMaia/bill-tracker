import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { buttonVariants } from '@/components/ui/button';
import styles from './landing.module.css';

/**
 * Small pieces of the tracker, drawn for the public pages' examples. They look
 * like the real components but hold no data and do nothing: the bills are made
 * up ("HB 000") and each example is one labelled picture to a screen reader.
 */

/** Lets a section finish fading in (`fade-in.tsx`) before its example starts. */
const WAIT_FOR_FADE = 0.55;

export const delay = (seconds: number) => ({ animationDelay: `${seconds + WAIT_FOR_FADE}s` });

/** Cross-fades from one look to the next, `at` seconds in. `to` is the resting look. */
export function Swap({ from, to, at, className }: { from: React.ReactNode; to: React.ReactNode; at: number; className?: string }) {
  return (
    <span className={cn('grid', className)}>
      <span className={cn('col-start-1 row-start-1 min-w-0', styles.out)} style={delay(at)}>
        {from}
      </span>
      <span className={cn('col-start-1 row-start-1 min-w-0', styles.in)} style={delay(at)}>
        {to}
      </span>
    </span>
  );
}

type Variant = 'default' | 'act' | 'act-outline' | 'outline';

/** Looks like a Button; a span, because nothing in an example can be pressed. */
export function FakeButton({ variant, icon: Icon, className, children }: { variant: Variant; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn(buttonVariants({ variant }), 'pointer-events-none h-8 gap-1.5 px-3', className)}>
      {Icon && <Icon />}
      {children}
    </span>
  );
}

/** A board card's one action, with the time left on its right. */
export function CardAction({ variant, icon: Icon, label, left }: { variant: 'act' | 'act-outline'; icon: LucideIcon; label: string; left?: string }) {
  return (
    <span className={cn(buttonVariants({ variant }), 'pointer-events-none flex h-9 w-full justify-between gap-2 px-3')}>
      <span className="flex items-center gap-2">
        <Icon />
        {label}
      </span>
      {left && <span className="font-medium">{left}</span>}
    </span>
  );
}

export function BillNumber({ children, className }: { children: string; className?: string }) {
  return <span className={cn('font-mono text-[15px] font-semibold leading-5 tracking-[0.02em]', className)}>{children}</span>;
}

const TONES = {
  plain: { card: 'border-rule bg-paper-raised', word: 'text-ulu', news: 'bg-paper-sunk' },
  failed: { card: 'border-lehua/30 bg-lehua-50', word: 'text-lehua', news: 'bg-white/80' },
  moving: { card: 'border-ochre/40 bg-ochre-50', word: 'text-alaea-800', news: 'bg-white/80' },
} as const;

export function ExampleCard({
  number,
  title,
  summary,
  news,
  tone = 'plain',
  status,
  note,
  action,
  className,
  trim = [],
}: {
  number: string;
  title: string;
  summary: string;
  news: React.ReactNode;
  tone?: keyof typeof TONES;
  /** Said in words under the number, on stopped bills. */
  status?: string;
  note?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  /** What to leave out on phones, or in any short window, so the example fits one screen. */
  trim?: ('summary' | 'summary-when-short' | 'news')[];
}) {
  const t = TONES[tone];
  return (
    <div className={cn('flex flex-col rounded-xl border p-3 pt-2.5 text-ink shadow-sm', t.card, className)}>
      <BillNumber className={t.word}>{number}</BillNumber>
      {status && <span className={cn('text-[13px] font-bold leading-[18px]', t.word)}>{status}</span>}
      <strong className={cn('mt-1 font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]', tone === 'failed' && 'text-ink-muted')}>
        {title}
      </strong>
      <span className={cn('mt-0.5 text-sm text-ink-muted', trim.includes('summary') && 'max-sm:hidden', trim.includes('summary-when-short') && '[@media(max-height:859px)]:hidden')}>{summary}</span>
      <div className={cn('mt-2.5 rounded px-2.5 py-2 text-[13px] leading-[18px]', t.news, trim.includes('news') && 'max-sm:hidden')}>{news}</div>
      {note}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** The outlined "Why?" on a card that stopped. */
export function WhyButton({ className }: { className?: string }) {
  return (
    <FakeButton variant="outline" className={cn('mt-2 h-7 self-end border-lehua/50 bg-transparent px-2.5 text-[13px] text-lehua', className)}>
      Why?
    </FakeButton>
  );
}
