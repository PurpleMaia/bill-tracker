'use client';

import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Kai", "Kai and Noe", "Kai, Noe and Pua". */
export const nameList = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export const TEXT_BUTTON =
  'rounded-sm text-sm font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 max-md:py-2';

/** The frame around a list of rows. */
export const LIST = cn('divide-y divide-rule overflow-hidden rounded-xl border border-rule bg-paper-raised', APPEAR);

export function ListBones({ rows = 5 }: { rows?: number }) {
  return (
    <Bones className="divide-y divide-rule overflow-hidden rounded-xl border border-rule bg-paper-raised">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-6 px-4 py-4">
          <div className="flex-1 space-y-2"><Bone className={cn('h-4', i % 2 ? 'w-1/2' : 'w-2/3')} /><Bone className="h-3.5 w-1/3" /></div>
          <Bone className="h-8 w-24" />
        </div>
      ))}
    </Bones>
  );
}

/** A quiet message in place of a list. */
export function EmptyNote({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-16 text-center', APPEAR)}>
      <h2 className="font-display text-xl font-bold leading-[26px]">{title}</h2>
      {children && <div className="mt-1 max-w-md text-[15px] leading-[23px] text-ink-muted">{children}</div>}
    </div>
  );
}

export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyNote title={`${what} didn’t load`}>
        <Button variant="outline" className="mt-3 text-ink" onClick={onRetry}>Try again</Button>
      </EmptyNote>
    </div>
  );
}

/** One person to tick. */
export function PersonCheck({ name, detail, checked, onToggle, disabled }: {
  name: string;
  detail?: string;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <label className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-paper-sunk">
      <Checkbox checked={checked} onCheckedChange={onToggle} disabled={disabled} />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
      {detail && <span className="shrink-0 text-[13px] text-ink-muted">{detail}</span>}
    </label>
  );
}
