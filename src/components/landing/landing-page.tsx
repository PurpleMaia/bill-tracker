import { cn } from '@/lib/core/utils';
import { BetaSection } from './beta-section';
import { BoardExample } from './board-example';
import { FadeIn } from './fade-in';
import { Hero } from './hero';
import { HEADLINE, NEXT_SESSION, PAGE_WIDTH, PHONE_PANEL, TWO_COLUMNS } from './layout';
import { PublicLink } from '@/components/main/page-fade';
import { SiteHeader } from './site-header';
import { StageJourney } from './stage-journey';

const SECTION_HEADLINE = cn(HEADLINE, 'text-[clamp(40px,5vw,60px)] leading-[1.05] max-sm:text-[32px]');
const LEAD = 'max-w-[28em] text-pretty text-[21px] leading-8 max-sm:text-[17px] max-sm:leading-[25px]';

const TOGETHER = [
  {
    icon: '/icons/pages/tracker.svg',
    title: 'Track with a team',
    text: 'Split up the bills, leave comments, and see whose testimony is in and which legislators have been contacted.',
  },
  {
    icon: '/icons/pages/community.svg',
    title: 'Find other advocates',
    text: 'See which bills other organizations across Hawaiʻi are following, and add them to your own list.',
  },
];

/** The public home page. Its job is beta signups; signed-in people never see it. */
export function LandingPage() {
  return (
    <div data-public-page className="bg-paper text-ink">
      <SiteHeader stepAsideFor="six-stages" />
      <main data-fades>
        <Hero />

        <section id="helps" className={cn(PAGE_WIDTH, 'scroll-mt-16 pb-12 sm:scroll-mt-20 pt-16 min-[801px]:pb-20 min-[801px]:pt-28')}>
          <FadeIn className={cn(TWO_COLUMNS, 'items-end gap-y-6')}>
            <h2 className={SECTION_HEADLINE}>A bill can stop at any step. The tracker helps you step in.</h2>
            <div>
              <p className={LEAD}>
                To become law, a bill has to pass the House and the Senate, then go to the Governor. Here’s how you can have a say at each step.
              </p>
              <PublicLink href="/learn" className="mt-2.5 inline-block text-[21px] font-bold leading-8 text-ulu max-sm:text-[17px] max-sm:leading-[25px] underline underline-offset-4 hover:decoration-2">
                First time? Learn the basics
              </PublicLink>
            </div>
          </FadeIn>
        </section>

        <StageJourney id="six-stages" />

        <section className={cn(PHONE_PANEL, 'mx-auto flex max-w-[1344px] flex-col gap-4 px-3 max-sm:py-4 sm:gap-10 sm:px-8 sm:py-16 min-[801px]:py-28')}>
          <FadeIn className={cn(TWO_COLUMNS, 'mx-auto w-full max-w-[1200px] items-end gap-y-3 px-2 sm:gap-y-6 sm:px-0')}>
            <h2 className={SECTION_HEADLINE}>All your bills, and what each one needs next.</h2>
            <p className={LEAD}>
              <span className="max-sm:hidden">
                See them on a board, sorted by stage, or switch to a spreadsheet view if you prefer. Every bill is organized with the newest change or closest deadline first.
              </span>
              <span className="sm:hidden">See them on a board, sorted by stage, or as a spreadsheet.</span>
            </p>
          </FadeIn>
          <FadeIn className="max-sm:flex max-sm:flex-1 max-sm:flex-col">
            <BoardExample />
          </FadeIn>
        </section>

        <section className={cn(PHONE_PANEL, 'bg-paper-sunk')}>
          <FadeIn className={cn(PAGE_WIDTH, 'grid items-start gap-x-14 gap-y-8 sm:gap-y-10 sm:py-16 md:grid-cols-3 min-[801px]:py-[104px]')}>
            <h2 className={cn(HEADLINE, 'text-[clamp(36px,3.6vw,44px)] leading-[1.14] max-sm:text-[32px]')}>More voices are harder to ignore.</h2>
            {TOGETHER.map(({ icon, title, text }) => (
              <div key={title} className="flex flex-col gap-3 sm:gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- tiny static asset */}
                <img src={icon} alt="" className="h-16 w-16" />
                <div className="flex flex-col gap-1 sm:gap-3.5">
                  <h3 className="font-display text-2xl font-extrabold leading-[30px] max-sm:text-xl max-sm:leading-6">{title}</h3>
                  <p className="text-lg leading-7 max-sm:text-base max-sm:leading-6">{text}</p>
                </div>
              </div>
            ))}
          </FadeIn>
        </section>
      </main>

      <BetaSection>
        <h2 className={cn(HEADLINE, 'text-[clamp(44px,5vw,64px)] leading-[1.05] max-sm:text-[34px]')}>
          <span className="block">Advocate now.</span> <span className="block">Start with one bill.</span>
        </h2>
        <p className="max-w-[26em] text-pretty text-[21px] leading-8 max-sm:text-[17px] max-sm:leading-6">
          {NEXT_SESSION} <span className="max-sm:hidden">Ask for a beta spot and pick your first bill.</span>
        </p>
      </BetaSection>
    </div>
  );
}
