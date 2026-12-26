'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { tagStyle } from '@/lib/tags/tag-colors';
import type { Tag } from '@/types/legislation';

type ChipTag = Pick<Tag, 'name' | 'color'>;

/** A tag, wherever one is shown. */
export function TagChip({ tag, className }: { tag: ChipTag; className?: string }) {
  return (
    <span
      className={cn('inline-block max-w-full truncate rounded-sm px-1.5 py-0.5 text-[13px] font-semibold leading-[18px]', className)}
      style={tagStyle(tag.color)}
    >
      {tag.name}
    </span>
  );
}

const TOGGLE =
  'inline-flex h-10 max-w-full items-center gap-2 rounded-md border px-2.5 text-sm transition-colors md:h-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:opacity-60';

/** A tag to switch on or off: a square of its colour, then all of its colour with a check. */
export function TagToggle({ tag, selected, onToggle, disabled }: {
  tag: ChipTag;
  selected: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const style = tagStyle(tag.color);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      disabled={disabled}
      onClick={onToggle}
      style={selected ? { ...style, borderColor: style.backgroundColor } : undefined}
      className={cn(TOGGLE, selected ? 'font-semibold' : 'border-rule-strong bg-paper-raised font-medium text-foreground hover:bg-paper-sunk')}
    >
      {selected
        ? <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />
        : <span className="h-3.5 w-3.5 shrink-0 rounded-[3px]" style={{ backgroundColor: style.backgroundColor }} aria-hidden="true" />}
      <span className="truncate">{tag.name}</span>
    </button>
  );
}

/** The same switch for something that has no colour, such as a year. */
export function OptionToggle({ selected, onToggle, children }: {
  selected: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      className={cn(TOGGLE, 'px-3', selected ? 'border-ulu bg-ulu-100 font-bold text-ulu' : 'border-rule-strong bg-paper-raised font-medium text-foreground hover:bg-paper-sunk')}
    >
      {children}
    </button>
  );
}
