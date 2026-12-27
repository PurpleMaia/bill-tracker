'use client';

import { cn } from '@/lib/core/utils';

const STEPS = [
  { number: 1, title: 'Write', short: 'Write' },
  { number: 2, title: 'Review', short: 'Review' },
  { number: 3, title: 'Send on the Capitol site', short: 'Send' },
] as const;

export type TestimonyStep = 1 | 2 | 3;

interface TestimonyStepperProps {
  step: TestimonyStep;
  onStepChange: (step: TestimonyStep) => void;
  /** Furthest step the user may jump to; later steps render disabled. */
  maxStep?: TestimonyStep;
}

/** The three steps by name: tabs with an underline on the one you are at. */
export function TestimonyStepper({ step, onStepChange, maxStep = 3 }: TestimonyStepperProps) {
  return (
    <nav aria-label="Testimony steps" className="flex w-full md:w-auto md:gap-2">
      {STEPS.map(({ number, title, short }) => {
        const current = number === step;
        return (
          <button
            key={number}
            type="button"
            onClick={() => onStepChange(number)}
            disabled={number > maxStep}
            aria-current={current ? 'step' : undefined}
            aria-label={`Step ${number}: ${title}`}
            className={cn(
              'h-10 flex-1 whitespace-nowrap border-b-[3px] px-3 text-sm transition-colors duration-100 md:h-12 md:flex-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              'disabled:pointer-events-none disabled:text-muted-foreground',
              current ? 'border-ulu font-bold text-foreground' : 'border-transparent font-medium text-foreground/80 hover:bg-paper-sunk',
            )}
          >
            {number}. <span className="lg:hidden">{short}</span>
            <span className="hidden lg:inline">{title}</span>
          </button>
        );
      })}
    </nav>
  );
}
