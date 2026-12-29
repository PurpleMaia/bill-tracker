import { cn } from '@/lib/core/utils';

/**
 * One grey bar of a skeleton. Size it like the text or control it stands for.
 * Wrap a set in <Bones> so it waits before showing and is hidden from screen
 * readers; the area it fills carries `aria-busy`.
 */
export function Bone({ className }: { className?: string }) {
  return <span className={cn('block rounded-sm bg-rule animate-pulse [animation-delay:calc(-1*var(--bone-age,0ms))] motion-reduce:animate-none', className)} />;
}

// A 12px bar per line of text. A radius would round the taller text box, not the
// bar, so shorter end pieces do it.
const INK = 'linear-gradient(hsl(var(--ink) / 0.13), hsl(var(--ink) / 0.13)) no-repeat';
const WORD_BAR = [
  `${INK} center / calc(100% - 4px) 12px`,
  `${INK} 1px center / 1px 10px`,
  `${INK} 0 center / 1px 8px`,
  `${INK} calc(100% - 1px) center / 1px 10px`,
  `${INK} 100% center / 1px 8px`,
].join(', ');

/**
 * A skeleton of words we can already guess: it wraps as they will, so the real
 * ones arrive without moving anything. Waits before showing, like <Bones>.
 */
export function BoneText({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="animate-bone-in select-none motion-reduce:animate-none">
      <span className="animate-pulse box-decoration-clone text-transparent motion-reduce:animate-none" style={{ background: WORD_BAR }}>
        {children}
      </span>
    </span>
  );
}

export function Bones({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div aria-hidden="true" className={cn('animate-bone-in motion-reduce:animate-none', className)}>
      {children}
    </div>
  );
}
