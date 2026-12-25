import { STEP_NOW, TRACK_FILL, type BillTone } from '@/lib/bills/bill-status-line';
import { deriveStageTrack } from '@/lib/bills/stage-track';
import { cn } from '@/lib/core/utils';

/**
 * StageTrack without its labels, for a card's tinted block. Decorative: the
 * status phrase above it says the same thing in words.
 */
export function MiniTrack({ status, dead, tone, className }: { status: string | null | undefined; dead: boolean; tone: BillTone; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex w-full items-center gap-1', className)}>
      {deriveStageTrack(status, dead).sections.map((section) => (
        <span key={section.id} className="flex items-center gap-px" style={{ flex: section.steps.length }}>
          {section.steps.map((step) => (
            <span key={step.id} className={cn(
                'h-[5px] flex-1 rounded-[2px]',
                step.state === 'upcoming' ? 'bg-paper-raised' : step.state === 'current' && tone !== 'failed' ? cn('h-2', STEP_NOW) : TRACK_FILL[tone],
                (step.state === 'failed' || step.state === 'current') && 'h-2',
              )} />
          ))}
        </span>
      ))}
    </span>
  );
}
