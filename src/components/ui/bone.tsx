import { cn } from '@/lib/core/utils';

/**
 * One grey bar of a skeleton. Size it like the text or control it stands for.
 * Wrap a set in <Bones> so it waits before showing and is hidden from screen
 * readers; the area it fills carries `aria-busy`.
 */
export function Bone({ className }: { className?: string }) {
  return <span className={cn('block rounded-sm bg-rule animate-pulse motion-reduce:animate-none', className)} />;
}

export function Bones({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div aria-hidden="true" className={cn('animate-bone-in motion-reduce:animate-none', className)}>
      {children}
    </div>
  );
}
