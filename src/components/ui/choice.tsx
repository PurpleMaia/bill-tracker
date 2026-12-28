import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/core/utils';

/** What being on means, in colour. Blue when it means nothing more than "on". */
const ON = {
  plain: 'bg-ulu-100 text-ulu',
  /** Takes something away, or says no. */
  danger: 'bg-lehua-100 text-lehua',
  /** Says yes, or is done. */
  good: 'bg-kalo-100 text-kalo',
  /** Waiting on you. */
  due: 'bg-alaea-100 text-alaea-700',
  /** Begun, not finished. */
  started: 'bg-ochre-100 text-alaea-800',
} as const;

/** Two or more options side by side, one of them on. */
export function Choice<T extends string>({ label, value, options, onChange, className }: {
  label: string;
  /** Null while nothing is chosen. */
  value: T | null;
  /** `count` sits after the label. */
  options: { value: T; label: string; count?: number; icon?: LucideIcon; tone?: keyof typeof ON }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex overflow-hidden rounded-md border border-rule-strong', className)}>
      {options.map(({ value: option, label: text, count, icon: Icon, tone = 'plain' }) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => { if (value !== option) onChange(option); }}
          className={cn(
            'flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap border-l border-rule-strong px-3.5 text-sm transition-colors duration-200 first:border-l-0 md:h-9',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            value !== option ? 'font-medium hover:bg-paper-sunk' : cn('font-bold', ON[tone]),
          )}
        >
          {Icon && <Icon className="h-4 w-4 shrink-0 max-[359px]:hidden" aria-hidden="true" />}
          {text}
          {count !== undefined && <span className="font-medium tabular-nums">{count}</span>}
        </button>
      ))}
    </div>
  );
}
