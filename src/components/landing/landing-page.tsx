import { cn } from '@/lib/core/utils';
import { BetaSection } from './beta-section';
import { BoardExample } from './board-example';
import { FadeIn } from './fade-in';
import { Hero } from './hero';
import { HEADLINE, NEXT_SESSION, PAGE_WIDTH, TWO_COLUMNS } from './layout';
import { PublicLink } from '@/components/main/page-fade';
import { SiteHeader } from './site-header';
import { StageJourney } from './stage-journey';

const SECTION_HEADLINE = cn(HEADLINE, 'text-[clamp(40px,5vw,60px)] leading-[1.05]');
const LEAD = 'max-w-[28em] text-pretty text-[21px] leading-8';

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

        <section id="helps" className={cn(PAGE_WIDTH, 'scroll-mt-20 pb-12 pt-16 min-[801px]:pb-20 min-[801px]:pt-28')}>
          <FadeIn className={cn(TWO_COLUMNS, 'items-end gap-y-6')}>
            <h2 className={SECTION_HEADLINE}>A bill can stop at any step. The tracker helps you step in.</h2>
            <div>
              <p className={LEAD}>
                To become law, a bill has to pass the House and the Senate, then go to the Governor. Here’s how you can have a say at each step.
              </p>
              <PublicLink href="/learn" className="mt-2.5 inline-block text-[21px] font-bold leading-8 text-ulu underline underline-offset-4 hover:decoration-2">
                First time? Learn the basics
              </PublicLink>
            </div>
          </FadeIn>
        </section>

        <StageJourney id="six-stages" />

        <section className="mx-auto flex max-w-[1344px] flex-col gap-10 px-3 py-16 sm:px-8 min-[801px]:py-28">
          <FadeIn className={cn(TWO_COLUMNS, 'mx-auto w-full max-w-[1200px] items-end gap-y-6 px-2 sm:px-0')}>
            <h2 className={SECTION_HEADLINE}>All your bills, and what each one needs next.</h2>
            <p className={LEAD}>
              See them on a board, sorted by stage, or switch to a spreadsheet view if you prefer. Every bill is organized with the newest change or closest deadline first.
            </p>
          </FadeIn>
          <FadeIn>
            <BoardExample />
          </FadeIn>
        </section>

        <section className="bg-paper-sunk">
          <FadeIn className={cn(PAGE_WIDTH, 'grid items-start gap-x-14 gap-y-10 py-16 md:grid-cols-3 min-[801px]:py-[104px]')}>
            <h2 className={cn(HEADLINE, 'text-[clamp(36px,3.6vw,44px)] leading-[1.14]')}>More voices are harder to ignore.</h2>
            {TOGETHER.map(({ icon, title, text }) => (
              <div key={title} className="flex flex-col gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- tiny static asset */}
                <img src={icon} alt="" className="h-16 w-16" />
                <h3 className="font-display text-2xl font-extrabold leading-[30px]">{title}</h3>
                <p className="text-lg leading-7">{text}</p>
              </div>
            ))}
          </FadeIn>
        </section>
      </main>

      <BetaSection>
        <h2 className={cn(HEADLINE, 'text-[clamp(44px,5vw,64px)] leading-[1.05]')}>
          <span className="block">Advocate now.</span> <span className="block">Start with one bill.</span>
        </h2>
        <p className="max-w-[26em] text-pretty text-[21px] leading-8">
          {NEXT_SESSION} Ask for a beta spot and pick your first bill.
        </p>
      </BetaSection>
    </div>
  );
}
