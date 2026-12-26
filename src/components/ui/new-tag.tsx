import { cn } from '@/lib/core/utils';

/**
 * Marks a feature that has just arrived, beside its name, or a bill's news you
 * have not opened yet. `solid` is for the news: it has to stand out on the tan panel.
 */
export function NewTag({ solid = false }: { solid?: boolean }) {
  return (
    <span
      className={cn(
        'shrink-0 rounded px-1.5 text-[13px] font-semibold leading-[18px]',
        solid ? 'bg-olive-bright text-foreground' : 'bg-olive-soft text-olive-dark',
      )}
    >
      New
    </span>
  );
}
