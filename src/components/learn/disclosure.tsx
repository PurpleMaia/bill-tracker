'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/core/utils';

/**
 * A heading that opens to its answer, which drops down as it fades in. Not a
 * <details>: browsers hide its content at once, so closing can't be animated in all of them.
 */
export function Disclosure({ label, startOpen = false, className, buttonClassName, children }: {
  label: string;
  startOpen?: boolean;
  className?: string;
  buttonClassName?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn('items-center text-left font-bold hover:text-ulu focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ulu focus-visible:ring-offset-2', buttonClassName)}
      >
        {label}
        <ChevronDown aria-hidden="true" className={cn('h-5 w-5 shrink-0 text-ulu transition-transform duration-300 ease-out motion-reduce:transition-none', open && 'rotate-180')} />
      </button>
      {/* `invisible` also keeps closed answers away from the keyboard and screen readers. */}
      <div
        id={id}
        className={cn(
          'grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-out motion-reduce:transition-none',
          open ? 'grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0'
        )}
      >
        {/* The side room keeps focus rings inside from being cut off. */}
        <div className="-mx-1 min-h-0 overflow-hidden px-1">{children}</div>
      </div>
    </div>
  );
}
