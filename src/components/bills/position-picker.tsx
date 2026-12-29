'use client';

import { Choice } from '@/components/ui/choice';
import { cn } from '@/lib/core/utils';
import { POSITION_CHOICES, type PositionChoice } from '@/lib/testimony/positions';
import type { TestimonyPosition } from '@/types/testimony';

/** Where someone stands on a bill, asked the same way everywhere. */
export function PositionPicker({ value, onChange, choices = POSITION_CHOICES, className }: {
  value: TestimonyPosition | null;
  onChange: (position: TestimonyPosition) => void;
  choices?: readonly PositionChoice[];
  className?: string;
}) {
  return (
    <Choice
      label="Your position"
      value={value}
      options={[...choices]}
      onChange={onChange}
      // Four options have to fit one row on a phone.
      className={cn(
        'bg-paper-raised [&>button]:px-1.5 max-[359px]:[&>button]:px-1 max-[359px]:[&>button]:text-[13px] sm:w-auto sm:[&>button]:px-3.5',
        choices.length > 2 && 'w-full',
        choices.length === 2 && '[&>button]:px-4',
        className,
      )}
    />
  );
}
