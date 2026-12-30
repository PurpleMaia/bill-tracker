import { cn } from '@/lib/core/utils';
import { BetaForm } from './beta-form';
import { FadeIn } from './fade-in';
import { PAGE_WIDTH, TWO_COLUMNS } from './layout';
import styles from './landing.module.css';

/** The last panel of the public pages: why to join, beside the form. */
export function BetaSection({ children }: { children: React.ReactNode }) {
  return (
    <section id="beta" data-fades className={cn('flex scroll-mt-16 flex-col bg-ulu-900 text-white min-[801px]:scroll-mt-0', styles.closing)}>
      <FadeIn
        className={cn(
          PAGE_WIDTH,
          TWO_COLUMNS,
          'flex-auto content-center items-center gap-y-14 py-16 min-[801px]:py-10 [@media(max-height:720px)]:min-[801px]:py-6'
        )}
      >
        <div className="flex flex-col gap-6">{children}</div>
        <BetaForm />
      </FadeIn>
      <SourceLine className="text-ulu-100" />
    </section>
  );
}

export function SourceLine({ className }: { className?: string }) {
  return (
    <footer className={cn(PAGE_WIDTH, 'pb-10 text-base', className)}>
      Bill information comes from the Hawaiʻi State Legislature’s website.
    </footer>
  );
}
