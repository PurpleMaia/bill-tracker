'use client';

import { cn } from '@/lib/core/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';

/**
 * "Tracked by: Me | Org name": whose bills the board and Take Action
 * show, the user's own or the whole org's. One choice for all of them, remembered. Looks like the Tracking filter in Find Bills. The callers
 * print the "Tracked by" label. Self-gating: renders nothing unless the user belongs
 * to an org, so solo and public users never see a scope choice.
 */
export function ViewScopeToggle({ by = 'tracked', className }: {
  /** What the choice is about: the bills someone tracks, or the testimony they wrote. */
  by?: 'tracked' | 'written';
  className?: string;
}) {
  const { activeTenant } = useAuth();
  const { viewMode, toggleViewMode } = useBills();
  if (!activeTenant) return null;

  const { name } = activeTenant;
  const written = by === 'written';
  const segments = [
    { mode: 'my-bills', label: 'Me', tip: written ? 'Only testimony you wrote' : 'Only the bills you track' },
    { mode: 'all-bills', label: name, tip: written ? `Testimony shared with ${name}` : `Every bill anyone at ${name} tracks` },
  ];

  return (
    <TooltipProvider delayDuration={300}>
      <div
        role="group"
        aria-label={written ? 'Show testimony written by' : 'Show bills tracked by'}
        className={cn('inline-flex overflow-hidden rounded-md border border-rule-strong bg-paper-raised', className)}
      >
        {segments.map(({ mode, label, tip }) => {
          const active = viewMode === mode;
          return (
            <Tooltip key={mode}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => { if (!active) toggleViewMode(); }}
                  className={cn(
                    'inline-flex h-[42px] md:h-[38px] items-center gap-1.5 px-3.5 text-sm transition-colors last:border-l last:border-rule-strong',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    active ? 'bg-ulu-100 font-bold text-ulu' : 'font-medium text-foreground hover:bg-paper-sunk'
                  )}
                >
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
