import { deriveStageTrack, type StageStepState } from '@/lib/bills/stage-track';
import { cn } from '@/lib/core/utils';

const FILL: Record<StageStepState, string> = {
  done: 'bg-ulu',
  current: 'bg-step-now',
  failed: 'bg-lehua',
  upcoming: 'bg-paper-raised',
};

/**
 * StageTrack without its labels, for a card's tinted block. Decorative: the
 * status phrase above it says the same thing in words.
 */
export function MiniTrack({ status, dead, className }: { status: string | null | undefined; dead: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex w-full gap-1', className)}>
      {deriveStageTrack(status, dead).sections.map((section) => (
        <span key={section.id} className="flex gap-px" style={{ flex: section.steps.length }}>
          {section.steps.map((step) => (
            <span key={step.id} className={cn('h-[5px] flex-1 rounded-[2px]', FILL[step.state])} />
          ))}
        </span>
      ))}
    </span>
  );
}
