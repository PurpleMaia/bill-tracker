'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/core/utils';
import { deriveStageTrack, type StageStepState } from '@/lib/bills/stage-track';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const STEP_FILL: Record<StageStepState, string> = {
  done: 'bg-primary',
  current: 'bg-amber-700',
  failed: 'bg-red-700',
  upcoming: 'bg-muted border border-border',
};

const STATE_WORD: Record<StageStepState, string> = {
  done: 'done',
  current: 'current step',
  failed: 'failed here',
  upcoming: 'not reached',
};

/**
 * The legislative path as sections of steps: first chamber, crossover,
 * conference, Governor. Done steps are filled, the step the bill is waiting at
 * is amber, and a failed bill's stopping step is red.
 */
export function StageTrack({
  status,
  dead,
  className,
}: {
  status: string | null | undefined;
  dead: boolean;
  className?: string;
}) {
  const track = useMemo(() => deriveStageTrack(status, dead), [status, dead]);

  return (
    <div className={className}>
      <TooltipProvider delayDuration={100}>
        {/* Sections grow by step count so every step bar is the same width. */}
        <ol className="flex w-full gap-1.5" aria-label="Legislative progress">
          {track.sections.map((section) => (
            <li key={section.id} className="min-w-0" style={{ flex: section.steps.length }}>
              <ol className="flex gap-0.5" aria-label={section.name}>
                {section.steps.map((step) => (
                  <li key={step.id} className="flex-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          aria-current={step.state === 'current' || step.state === 'failed' ? 'step' : undefined}
                          className={cn(
                            'block h-1.5 rounded-full',
                            STEP_FILL[step.state],
                            step.state === 'current' && 'h-2 -my-[1px]',
                          )}
                        >
                          <span className="sr-only">
                            {section.name}: {step.label}, {STATE_WORD[step.state]}
                          </span>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>
                          {section.name} · {step.label}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </li>
                ))}
              </ol>
              <div
                aria-hidden="true"
                className={cn(
                  'mt-1.5 truncate text-[11px] leading-tight',
                  section.active ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                {section.shortName}
              </div>
            </li>
          ))}
        </ol>
      </TooltipProvider>
    </div>
  );
}
