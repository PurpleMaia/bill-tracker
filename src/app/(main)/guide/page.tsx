import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BookOpen,
  BookmarkPlus,
  CalendarDaysIcon,
  KanbanSquareIcon,
  FileText,
  Landmark,
  Menu,
  Users,
  Search,
  SquareKanban,
  Table,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { ReplayTourButton } from '@/components/tour/replay-tour-button';
import { StepVideo } from '@/components/tour/step-video';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/core/utils';

export const metadata: Metadata = {
  title: 'Getting started | Hawaiʻi Bill Tracker',
  description:
    'A quick guide to finding, tracking, and speaking up on Hawaiʻi legislation with the Bill Tracker.',
};

interface Step {
  icon: LucideIcon;
  title: string;
  where: string;
  href: string;
  body: React.ReactNode;
  tips: React.ReactNode[];
  /** Clip name in public/tutorial, when a recording exists for this step. */
  video?: string;
}

/**
 * A look-alike of a real app button, shown inline so readers can recognize it.
 * A span, not a button: it only illustrates and does nothing when clicked.
 */
function ButtonLook({
  icon: Icon,
  label,
  variant = 'default',
}: {
  icon: LucideIcon;
  label: string;
  variant?: 'default' | 'outline';
}) {
  return (
    <span
      className={cn(
        buttonVariants({ variant }),
        'pointer-events-none mx-0.5 h-7 gap-1.5 px-2.5 align-middle text-xs [&_svg]:size-3.5',
      )}
    >
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}

/** A look-alike of a Find Bills suggestion pill (the "Try searching for" chips). */
function KeywordLook({ term }: { term: string }) {
  return (
    <span className="mx-0.5 inline-block whitespace-nowrap rounded-full border border-primary-foreground/25 bg-primary px-2.5 py-0.5 align-middle text-xs text-primary-foreground">
      {term}
    </span>
  );
}

/**
 * A look-alike of a header sub-nav tab (components/main/view-toggle.tsx and
 * components/take-action/take-action-subnav.tsx), drawn unselected on its grey
 * tab strip so it matches what the reader sees before clicking it.
 */
function TabLook({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="mx-0.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-secondary px-2 py-0.5 align-middle text-xs font-medium text-secondary-foreground shadow-sm">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

const STEPS: Step[] = [
  {
    icon: Search,
    video: 'discover',
    title: 'Find bills',
    where: 'Find Bills',
    href: '/find-bills',
    body: (
      <>
        Search by bill number, title, or what a bill says. Not sure where to start? Try a topic
        like <KeywordLook term="food security" /> or <KeywordLook term="agriculture" />.
      </>
    ),
    tips: [
      'Use the filters to narrow results: session year, chamber (House or Senate), active or failed, stage, and whether you already track it.',
      'Click a bill to read its summary, its history, and its versions.',
    ],
  },
  {
    icon: BookmarkPlus,
    title: 'Track the ones you care about',
    where: 'Track button',
    href: '/find-bills',
    body: (
      <>
        Press <ButtonLook icon={UserPlus} label="Track" /> on any bill to add it to your own list. You&rsquo;ll need to be
        logged in to do this.
      </>
    ),
    tips: ['You can stop tracking a bill at any time.'],
  },
  {
    icon: SquareKanban,
    video: 'your-bills',
    title: 'Follow your bills',
    where: 'Your Tracker',
    href: '/tracker',
    body: <>Everything you track lives here. Switch between three views with the tabs at the top.</>,
    tips: [
      <>
        <TabLook icon={KanbanSquareIcon} label="Kanban" /> one column per stage, so you can see at a glance where each bill
        stands.
      </>,
      <>
        <TabLook icon={Table} label="Spreadsheet" /> the same bills as a table you can sort, filter, and export.
      </>,
      <>
        <TabLook icon={CalendarDaysIcon} label="Calendar" /> the dates that matter. Colored dots mark when a bill has a hearing
        scheduled, crossed over, went to conference, reached the Governor, or failed. Tap a day to
        see its bills.
      </>,
      'Search, tags, and years narrow whichever view you are in.',
    ],
  },
  {
    icon: FileText,
    video: 'testimonies',
    title: 'Speak up on a bill',
    where: 'Take Action',
    href: '/take-action',
    body: (
      <>
        Testimony is your chance to tell a committee what you think of a bill. The guided editor
        helps you <strong>write</strong> it and <strong>download</strong> it, then shows you how to{' '}
        <strong>submit it yourself</strong> on capitol.hawaii.gov. The Hawaiʻi Bill Tracker can&rsquo;t submit testimony
        for you. You can also ask legislators to act on a bill, like scheduling a hearing or meeting
        with you, from the <TabLook icon={Landmark} label="Contact Legislators" /> tab.
      </>
    ),
    tips: [
      'Testimony is generally due 24 hours before the hearing, so check the hearing date first.',
      <>
        Your drafts are saved on the <TabLook icon={FileText} label="Testimony" /> tab. After you submit on the Capitol
        site, mark it submitted to keep track.
      </>,
      <>
        The <TabLook icon={Landmark} label="Contact Legislators" /> tab lists the bills you track where a call or email
        can help right now. After you reach out, mark who you contacted so you and your team can see
        it.
      </>,
      <>
        Open any bill and press{' '}
        <ButtonLook icon={Landmark} label="Contact Legislator" variant="outline" /> to write to the
        legislators who can act on it. The message is sent from your own email app, not by the
        Hawaiʻi Bill Tracker. Once a bill reaches the Governor, the button becomes{' '}
        <ButtonLook icon={Landmark} label="Contact Governor" variant="outline" />.
      </>,
    ],
  },
  {
    icon: Users,
    video: 'boards',
    title: 'See what other groups are tracking',
    where: 'Community',
    href: '/community',
    body: (
      <>
        Organizations share the bills they follow. Browse their boards (view only) to discover
        what matters to groups you care about.
      </>
    ),
    tips: [],
  },
];

const TERMS: { term: string; meaning: string }[] = [
  { term: 'Crossover', meaning: 'A bill passed its first chamber and moves to the other one.' },
  { term: 'Conference', meaning: 'House and Senate meet to agree on one final version.' },
  { term: 'Governor', meaning: 'The bill is on the Governor’s desk to sign, veto, or let become law.' },
  { term: 'Dead bill', meaning: 'A bill that missed a deadline or was deferred. It usually can’t move forward this session.' },
];

export default function GuidePage() {
  return (
    // Widens on larger screens so the step videos (16:9 screen recordings) stay
    // readable instead of shrinking to a thumbnail.
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12 lg:max-w-3xl 2xl:max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Getting started</h1>
        <ReplayTourButton />
      </div>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        Every year the Hawaiʻi Legislature considers thousands of bills. This tool helps you find
        the ones that matter to you, follow them as they move, and have your say. Five steps, about
        two minutes.
      </p>

      {/* Phones only: page nav is behind the header's hamburger, not visible links. */}
      <div className="mt-6 flex items-start gap-3 rounded-lg border border-primary/20 bg-secondary p-4 md:hidden">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"
          aria-hidden
        >
          <Menu className="h-5 w-5" />
        </span>
        <p className="text-sm leading-relaxed">
          <span className="font-medium">Getting around on your phone:</span>{' '}
          <span className="text-muted-foreground">
            tap the <strong>☰ menu</strong> at the top left of the screen to switch between{' '}
            <strong>Find Bills</strong>, <strong>Your Tracker</strong>, <strong>Take Action</strong>, and{' '}
            <strong>Community</strong>.
          </span>
        </p>
      </div>

      <ol className="mt-8 space-y-4">
        {STEPS.map((step, i) => (
          <li key={step.title} className="rounded-lg border bg-card p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                aria-hidden
              >
                <step.icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Step {i + 1} ·{' '}
                  <Link href={step.href} className="underline-offset-2 hover:underline">
                    {step.where}
                  </Link>
                </p>
                <h2 className="mt-0.5 text-lg font-semibold">{step.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
              </div>
            </div>
            {/* Full card width (not indented under the icon) so the clip gets
                as much room as the screen allows. */}
            {step.video && (
              <StepVideo name={step.video} label={`${step.title} demo`} className="mt-4" />
            )}
            {step.tips.length > 0 && (
              <ul className="ml-12 mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-olive-dark">
                {step.tips.map((tip, j) => (
                  <li key={j}>{tip}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>

      <section className="mt-10" aria-labelledby="terms-heading">
        <h2 id="terms-heading" className="text-lg font-semibold">
          Words you&rsquo;ll see
        </h2>
        <dl className="mt-3 divide-y rounded-lg border bg-card text-sm">
          {TERMS.map(({ term, meaning }) => (
            <div key={term} className="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_1fr] sm:gap-4">
              <dt className="font-medium">{term}</dt>
              <dd className="text-muted-foreground">{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-10 flex flex-col gap-3 rounded-lg bg-secondary p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <p className="text-sm">
            <span className="font-medium">Want the bigger picture?</span>{' '}
            <span className="text-muted-foreground">
              See how a bill becomes law, and why most never do.
            </span>
          </p>
        </div>
        <Link
          href="/learn"
          className="shrink-0 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          How a bill becomes law →
        </Link>
      </div>
    </div>
  );
}
