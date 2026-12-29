import type { ReactNode } from 'react';
import { cn } from '@/lib/core/utils';

/** A page with nothing to show yet: what that means, and the way on. */
export function NoteCard({ title, children, actions, className }: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('w-full max-w-[560px] rounded-xl border bg-paper-raised px-6 py-10 text-center', className)}>
      <h2 className="font-display text-xl font-extrabold tracking-[-0.01em]">{title}</h2>
      <p className="mt-2 text-base">{children}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>
    </section>
  );
}
