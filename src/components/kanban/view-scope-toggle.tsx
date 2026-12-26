'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';

/**
 * "Tracked by: Me | Org name": whose bills the board shows, the user's own or
 * the whole org's. Looks like the Tracking filter in Find Bills. The callers
 * print the "Tracked by" label. Self-gating: renders nothing unless the user belongs
 * to an org, so solo and public users never see a scope choice.
 */
export function ViewScopeToggle({ className }: { className?: string }) {
  const { activeTenant } = useAuth();
  const { viewMode, toggleViewMode, loadingBills } = useBills();

  // Track which segment was just clicked so we can show a pending spinner
  // on it while the refetch is in flight.
  const [pendingMode, setPendingMode] = useState<'my-bills' | 'all-bills' | null>(null);

  useEffect(() => {
    if (!loadingBills) setPendingMode(null);
  }, [loadingBills]);

  if (!activeTenant) return null;

  const segments = [
    { mode: 'my-bills' as const, label: 'Me', tip: 'Only the bills you track' },
    { mode: 'all-bills' as const, label: activeTenant.name, tip: `Every bill anyone at ${activeTenant.name} tracks` },
  ];

  return (
    <TooltipProvider delayDuration={300}>
      <div
        role="group"
        aria-label="Show bills tracked by"
        className={cn('inline-flex overflow-hidden rounded-md border border-rule-strong bg-paper-raised', className)}
      >
        {segments.map(({ mode, label, tip }) => {
          const active = viewMode === mode;
          const pending = pendingMode === mode && loadingBills;
          return (
            <Tooltip key={mode}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (!active) {
                      setPendingMode(mode);
                      toggleViewMode();
                    }
                  }}
                  className={cn(
                    'inline-flex h-[42px] md:h-[38px] items-center gap-1.5 px-3.5 text-sm transition-colors last:border-l last:border-rule-strong',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    active ? 'bg-ulu-100 font-bold text-ulu' : 'font-medium text-foreground hover:bg-paper-sunk'
                  )}
                >
                  {pending && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />}
                  <span className="truncate md:max-w-[220px]">{label}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-[13px] font-medium">{tip}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
