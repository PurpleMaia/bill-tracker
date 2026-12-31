import { cn } from '@/lib/core/utils';
import { BetaForm } from './beta-form';
import { FadeIn } from './fade-in';
import { PAGE_WIDTH, TWO_COLUMNS } from './layout';
import { PublicLink } from '@/components/main/page-fade';
import { CONTACT_EMAIL } from '@/lib/core/contact';
import styles from './landing.module.css';

/** The last panel of the public pages: why to join, beside the form. */
export function BetaSection({ children }: { children: React.ReactNode }) {
  return (
    <section id="beta" data-fades className={cn('flex scroll-mt-16 flex-col bg-ulu-900 text-white max-sm:min-h-[calc(100svh-67px)] min-[801px]:scroll-mt-0', styles.closing)}>
      <FadeIn
        className={cn(
          PAGE_WIDTH,
          TWO_COLUMNS,
          'flex-auto content-center items-center gap-y-4 py-4 sm:gap-y-14 sm:py-16 min-[801px]:py-10 [@media(max-height:720px)]:min-[801px]:py-6'
        )}
      >
        <div className="flex flex-col gap-2 sm:gap-6">{children}</div>
        <BetaForm />
      </FadeIn>
      <SourceLine underForm className="text-ulu-100" />
    </section>
  );
}

const FOOTER_LINK = 'relative font-semibold underline underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-2.5 hover:decoration-2';

/**
 * The foot of every public page: where the bills come from, privacy, and how to reach us.
 * `underForm`: the beta form just above links to privacy too, so phones leave it out here.
 */
export function SourceLine({ className, underForm }: { className?: string; underForm?: boolean }) {
  return (
    <footer className={cn(PAGE_WIDTH, 'flex flex-wrap justify-between gap-x-6 gap-y-2 pb-10 text-base max-sm:pb-3 max-sm:text-[13px] max-sm:leading-[18px]', underForm && 'max-sm:flex-nowrap', className)}>
      <span>Bill information comes from the Hawaiʻi State Legislature’s website.</span>
      <span className="flex gap-6 whitespace-nowrap">
        <PublicLink href="/privacy" className={cn(FOOTER_LINK, underForm && 'max-sm:hidden')}>Privacy</PublicLink>
        <a href={`mailto:${CONTACT_EMAIL}`} className={FOOTER_LINK}>Contact us</a>
      </span>
    </footer>
  );
}
