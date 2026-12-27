import type { ReactNode } from 'react';
import { cn } from '@/lib/core/utils';

/**
 * The first thing on the testimony writer and the contact page: what is
 * happening and what to do about it. `soon` is for things due within two days.
 */
export function LeadLine({ label, tone, title, children }: {
  /** Names the section for screen readers. */
  label: string;
  tone: 'soon' | 'set' | 'quiet';
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className={cn(
        'rounded-xl px-4 py-3',
        tone === 'soon' ? 'bg-alaea-100' : tone === 'set' ? 'bg-ochre-soft' : 'bg-paper-sunk',
      )}
    >
      <h2 className="text-base font-bold leading-snug">{title}</h2>
      <p className="mt-0.5 text-sm leading-relaxed">{children}</p>
    </section>
  );
}
