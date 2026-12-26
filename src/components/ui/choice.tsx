import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/core/utils';

/** Two or more options side by side, one of them on. */
export function Choice<T extends string>({ label, value, options, onChange, className }: {
  label: string;
  value: T;
  /** `danger` turns red when on: the choice takes something away. */
  options: { value: T; label: string; icon?: LucideIcon; danger?: boolean }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex overflow-hidden rounded-md border border-rule-strong', className)}>
      {options.map(({ value: option, label: text, icon: Icon, danger }) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => { if (value !== option) onChange(option); }}
          className={cn(
            'flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap border-l border-rule-strong px-3.5 text-sm first:border-l-0 md:h-9',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            value !== option ? 'font-medium hover:bg-paper-sunk' : danger ? 'bg-lehua-100 font-bold text-lehua' : 'bg-ulu-100 font-bold text-ulu',
          )}
        >
          {Icon && <Icon className="h-4 w-4 shrink-0 max-[359px]:hidden" aria-hidden="true" />}
          {text}
        </button>
      ))}
    </div>
  );
}
