'use client';

import type { ReactNode } from 'react';
import { ViewScopeToggle } from '@/components/kanban/view-scope-toggle';
import { useAuth } from '@/hooks/contexts/auth-context';

/**
 * Above a Take Action list: whose it is on the left (the same choice as on the
 * board, for members of an org), then which part of it. Phones stack the two.
 */
export function ListBar({ by = 'tracked', children }: { by?: 'tracked' | 'written'; children: ReactNode }) {
  const { activeTenant } = useAuth();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {activeTenant && (
        <div className="flex min-w-0 items-center gap-2.5 max-md:w-full">
          <span className="shrink-0 text-sm font-bold" aria-hidden="true">{by === 'written' ? 'Written by' : 'Tracked by'}</span>
          <ViewScopeToggle
            by={by}
            className="min-w-0 max-md:flex-1 [&>button:last-child]:flex-1 [&>button]:h-10 [&>button]:min-w-0 [&>button]:justify-center md:[&>button]:h-9"
          />
        </div>
      )}
      <div className="flex items-center justify-between gap-3 max-md:w-full max-md:flex-1">{children}</div>
    </div>
  );
}
