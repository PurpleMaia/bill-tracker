import type { Metadata } from 'next';
import { SourceLine } from '@/components/landing/beta-section';
import { HEADLINE, PAGE_WIDTH } from '@/components/landing/layout';
import { SiteHeader, SiteNavRow } from '@/components/landing/site-header';
import { CONTACT_EMAIL } from '@/lib/core/contact';
import { cn } from '@/lib/core/utils';

export const metadata: Metadata = {
  description: 'What the Hawaiʻi Bill Tracker keeps about you, who can see it, and how to reach us.',
};

const LINK = 'font-bold text-ulu underline underline-offset-4 hover:decoration-2';

/**
 * Every line describes what the code does. When you store something new about people,
 * show it to someone new, or send it to a new service, change this page and its date.
 */
const SECTIONS: { title: string; items: React.ReactNode[] }[] = [
  {
    title: 'If you ask to join the beta',
    items: ['We keep your name, your email and how you follow bills. We use them only to write to you about the beta.'],
  },
  {
    title: 'If you have an account',
    items: [
      'We keep your name, username and email. Your password is stored scrambled, so we can’t read it.',
      'If you sign in with Google, we get your name, email and profile photo. We never see your Google password.',
      'We keep what you do here: the bills you track, where you stand on them, your testimony, comments, notes, tags and settings, and which legislators you marked as contacted.',
    ],
  },
  {
    title: 'Who can see it',
    items: [
      'If you’re on a team, its members can see the bills you track, your comments, the legislators you contacted, and the testimony you write for it, drafts included. Its admins can also edit that testimony.',
      'Where you stand on a bill is only shown to you, unless you say so in testimony. So are notes you write without a team.',
      'A team can make its board public. That shows its bills and which ones have testimony, not who tracked or wrote what.',
      'Testimony is encrypted where we store it. We never submit it for you. Once you submit it on the Capitol’s website, the Legislature’s own rules apply, and it usually becomes public.',
      'The people who run the tracker can reach stored information when they need to fix a problem.',
    ],
  },
  {
    title: 'How we count visits',
    items: [
      'We record which pages and features get used so we know what to improve. If you’re signed out, your browser gets a random ID instead of a name. These records don’t include your IP address.',
      'There are no ads and no advertising trackers.',
      'One cookie keeps you signed in, for up to 7 days. Your browser also remembers small things, like your filters and which tips you’ve seen.',
    ],
  },
  {
    title: 'AI',
    items: [
      'AI is optional, and off until you turn it on. We host our own AI model, and your data is never used to improve it.',
      'It reads bills and the Legislature’s reports. It doesn’t read your testimony, comments or notes.',
    ],
  },
  {
    title: 'Services we rely on',
    items: [
      'Resend delivers our emails, so it handles your email address and what the email says.',
      'Better Stack tells us when something breaks. We remove email addresses, passwords and testimony from those reports.',
      'Google confirms who you are, if you choose to sign in with it.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div data-public-page className="flex min-h-dvh flex-col bg-paper text-ink">
      <SiteHeader />
      <SiteNavRow />
      <main data-fades className={cn(PAGE_WIDTH, 'flex-1 pb-16 pt-10 sm:pb-24 sm:pt-20')}>
        <h1 className={cn(HEADLINE, 'text-[clamp(40px,5vw,60px)] leading-[1.05] max-sm:text-[34px]')}>Your privacy</h1>
        <p className="mt-4 max-w-[34em] text-pretty text-[21px] leading-8 max-sm:text-[17px] max-sm:leading-[25px]">
          What the Hawaiʻi Bill Tracker keeps about you, who can see it, and how to reach us.
        </p>
        <p className="mt-3 text-[15px] text-ink-muted">Last updated December 31, 2026</p>

        <div className="mt-10 border-b border-rule sm:mt-14">
          {SECTIONS.map(({ title, items }) => (
            <Section key={title} title={title}>
              {items.length === 1 ? (
                <p>{items[0]}</p>
              ) : (
                <ul className="flex list-disc flex-col gap-2.5 pl-5 marker:text-ink-muted">
                  {items.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              )}
            </Section>
          ))}
          <Section id="contact" title="Contact us">
            <p>
              Write to{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>{CONTACT_EMAIL}</a>{' '}
              with a question, or to see, correct or delete what we keep about you.
            </p>
            <p className="mt-2.5">The tracker is made by Hawaiʻi Food+ Policy and Purple Maiʻa Foundation’s ʻĀina Foundry.</p>
          </Section>
        </div>
      </main>
      <SourceLine className="text-ink-muted" />
    </div>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-24 gap-x-20 gap-y-3 border-t border-rule py-7 min-[801px]:grid-cols-[1fr_2fr] sm:py-9">
      <h2 className="font-display text-2xl font-extrabold leading-[30px] tracking-[-0.01em] max-sm:text-xl max-sm:leading-6">{title}</h2>
      <div className="max-w-[40em] text-pretty text-lg leading-7 max-sm:text-base max-sm:leading-6">{children}</div>
    </section>
  );
}
