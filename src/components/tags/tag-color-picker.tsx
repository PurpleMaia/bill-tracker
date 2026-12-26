'use client';

import { useId } from 'react';
import { Check, Plus } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { DEFAULT_TAG_COLOR, TAG_COLORS, tagStyle } from '@/lib/tags/tag-colors';

const SWATCH =
  'relative flex h-10 cursor-pointer items-center justify-center rounded-md md:h-8 md:w-8 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2';

/** The app's own tag colours, then any other colour at all. */
export function TagColorPicker({ value, onChange }: {
  /** Null while there is none to show yet. */
  value: string | null;
  onChange: (color: string) => void;
}) {
  const name = useId();
  const current = value?.toLowerCase();
  const custom = !!value && !TAG_COLORS.some((c) => c.value === current);
  return (
    <fieldset>
      <legend className="sr-only">Tag color</legend>
      <div className="grid grid-cols-9 gap-1.5 md:flex">
        {TAG_COLORS.map(({ name: label, value: color }) => (
          <label key={color} title={label} className={SWATCH} style={tagStyle(color)}>
            <input type="radio" name={name} checked={current === color} onChange={() => onChange(color)} aria-label={label} className="sr-only" />
            {current === color && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
          </label>
        ))}
        <label
          title="Another color"
          className={cn(SWATCH, !custom && 'border border-dashed border-rule-strong text-muted-foreground hover:bg-paper-sunk')}
          style={custom ? tagStyle(value) : undefined}
        >
          <input type="color" value={value ?? DEFAULT_TAG_COLOR} onChange={(e) => onChange(e.target.value)} aria-label="Another color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          {custom ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
        </label>
      </div>
    </fieldset>
  );
}
