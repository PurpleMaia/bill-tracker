'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/core/utils';
import { STEP_NOW, TRACK_FILL, type BillTone } from '@/lib/bills/bill-status-line';
import { deriveStageTrack, type StageStepState } from '@/lib/bills/stage-track';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const STATE_WORD: Record<StageStepState, string> = {
  done: 'done',
  current: 'current step',
  failed: 'failed here',
  upcoming: 'not reached',
};

/**
 * The legislative path as sections of steps: first chamber, crossover,
 * conference, Governor. Done steps are filled, the step the bill is waiting at
 * is burnt orange, and a failed bill's stopping step is red.
 */
export function StageTrack({
  status,
  dead,
  tone,
  className,
}: {
  status: string | null | undefined;
  dead: boolean;
  tone: BillTone;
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
                            'block h-1.5 rounded-sm',
                            step.state === 'upcoming'
                              ? 'border border-rule bg-paper-sunk'
                              : step.state === 'current' && tone !== 'failed'
                                ? STEP_NOW
                                : TRACK_FILL[tone],
                            (step.state === 'current' || step.state === 'failed') && '-my-px h-2',
                          )}
                        >
                          <span className="sr-only">
                            {section.name}: {step.label}, {STATE_WORD[step.state]}
                          </span>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>
                          {section.name}: {step.label}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </li>
                ))}
              </ol>
              <div
                aria-hidden="true"
                className={cn(
                  'mt-1.5 whitespace-nowrap text-[13px] leading-[18px]',
                  section.active ? 'font-bold text-ink' : 'text-ink-muted',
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
