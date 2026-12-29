import { Check, Mail, PenLine, Phone } from 'lucide-react';
import { BillNumber, CardAction, FakeButton } from '@/components/landing/example-bits';

/** The words of the Learn page, kept apart from its layout in learn-walkthrough.tsx. */

export type Chamber = 'House' | 'Senate';

export interface Word {
  term: string;
  meaning: React.ReactNode;
}

const LINK = 'font-semibold text-ulu underline underline-offset-4';

export const BASICS: Word[] = [
  { term: 'Bill', meaning: 'A proposal to make a new law, or to change or remove one.' },
  {
    term: 'House and Senate',
    meaning: 'The two halves of the Legislature, also called chambers. A bill has to pass both. You have a representative in the House and a senator in the Senate.',
  },
  {
    term: 'Committee',
    meaning: 'A small group of legislators who focus on one subject, like education or agriculture. A bill can be sent to several, and every one of them has to pass it.',
  },
  { term: 'Testimony', meaning: 'What you tell a committee about a bill, in writing or out loud. Anyone can give it.' },
  { term: 'Hearing', meaning: 'A public meeting where one committee makes its decision on a bill. Submit your testimony before it starts.' },
  { term: 'Conference', meaning: 'Where a few House and Senate members work out the differences when each side passed its own version of a bill.' },
];

export interface LearnStage {
  /** Shown instead of the stage's own name, when it differs. */
  title?: string;
  subtitle: string;
  text: string;
  yourPart: React.ReactNode;
  help: { title: string; example: React.ReactNode; text: string };
  ground: string;
  /** Text color of the number and small labels: the stage's own hue. */
  tone: string;
}

/**
 * The six stages, keyed by PROGRESS_STAGES id. Written for a bill that starts in
 * `first` and crosses over to `second`, so a Senate bill's reader isn't told to
 * swap the names in their head.
 */
export function learnStages(first: Chamber, second: Chamber): Record<string, LearnStage> {
  return {
    introduced: {
      subtitle: 'A bill is filed',
      text: `A legislator files the bill in the ${first}. It gets a number and is sent to one or more committees.`,
      yourPart: (
        <>
          Read what it would do. Then tell your own legislators why it matters to you. To find yours, go to{' '}
          <a href="https://www.capitol.hawaii.gov/" className={LINK}>capitol.hawaii.gov</a>, open “Legislature” and choose “Find Your Legislator.”
        </>
      ),
      help: {
        title: 'See who has your bill now, and who gets it next.',
        example: (
          <span className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <span className="col-span-2">
              <BillNumber className="mr-1 text-ulu">HB 000</BillNumber> <strong>School Meals</strong>
            </span>
            <span className="text-ink-muted">Now with</span>
            <strong>Education</strong>
            <span className="text-ink-muted">Then goes to</span>
            <strong>Agriculture, then Finance</strong>
          </span>
        ),
        text: 'The Legislature lists committees by code, like EDN. The tracker gives you the full names, in order, so you know whose decision comes first.',
      },
      ground: 'bg-paper',
      tone: 'text-ulu',
    },
    'orig-chamber': {
      subtitle: `The ${first} reviews it`,
      text: `Each ${first} committee needs to hold a hearing and vote. Most bills stop here, because the committee’s leader, called the chair, doesn’t have to schedule one.`,
      yourPart: 'Ask the chair for a hearing. A short email or call is enough, and the tracker shows you who to contact. Once there’s a date, send testimony.',
      help: {
        title: 'Know the date, and how long you have.',
        example: (
          <span className="flex flex-col gap-3">
            <span>
              <strong>Hearing Wed, Feb 10, 9:30 AM</strong>
              <br />
              <span className="text-ink-muted">Education Committee</span>
            </span>
            <CardAction variant="act" icon={PenLine} label="Write testimony" left="due in 3 days" />
          </span>
        ),
        text: 'Your bill’s card shows the hearing and counts down to the testimony deadline. If no hearing is set, it shows you who to ask.',
      },
      ground: 'bg-ulu-100',
      tone: 'text-ulu',
    },
    'non-orig-chamber': {
      subtitle: `The ${second} reviews it`,
      text: `The bill moves to the ${second} and goes through committees again. The House and Senate have to agree on the same words.`,
      yourPart: 'Testify again. These are new committees, and the bill may have changed.',
      help: {
        title: 'Spot what changed before you testify.',
        example: (
          <span className="leading-7">
            Free lunch for <del className="bg-lehua-100 px-0.5 text-lehua">all students</del>{' '}
            <ins className="bg-kalo-100 px-0.5 text-kalo">students who qualify</ins> in public schools.
          </span>
        ),
        text: 'The tracker marks the words that were added and taken out, so you can tell if it’s still the bill you supported.',
      },
      ground: 'bg-sand',
      tone: 'text-alaea-800',
    },
    conference: {
      subtitle: 'They settle on one version',
      text: 'If the House and Senate passed different versions, a few members from each meet to write one. If they can’t agree, the bill stops.',
      yourPart: 'No public testimony is taken now. Call or email the negotiators instead.',
      help: {
        title: 'Reach the people deciding right now.',
        example: (
          <span className="flex flex-col gap-3">
            <Negotiator name="Rep. Example" chamber="House">
              <span className="flex items-center gap-1.5 font-semibold text-kalo">
                <Check aria-hidden="true" className="h-4 w-4" />
                Contacted
              </span>
            </Negotiator>
            <Negotiator name="Sen. Example" chamber="Senate">
              <FakeButton variant="default" icon={Mail}>Email</FakeButton>
            </Negotiator>
          </span>
        ),
        text: 'Your contact list switches to those negotiators, called conferees, and keeps track of who you’ve already reached.',
      },
      ground: 'bg-uala-100',
      tone: 'text-uala',
    },
    governor: {
      subtitle: 'Sign it or veto it',
      text: 'The Governor can sign the bill, veto it, or let it become law without a signature.',
      yourPart: 'Call or write, and ask for a signature or a veto.',
      help: {
        title: 'Start with words you can use.',
        example: (
          <span className="flex flex-col gap-1.5">
            <strong className="flex items-center gap-2">
              <Phone aria-hidden="true" className="h-4 w-4" />
              Call script
            </strong>
            I’m calling to respectfully ask the Governor to sign HB&nbsp;000 into law.
          </span>
        ),
        text: 'The tracker tells you when the bill reaches the Governor and gives you a short script to make your own.',
      },
      ground: 'bg-alaea-100',
      tone: 'text-alaea-800',
    },
    law: {
      title: 'Law, or not',
      subtitle: 'How it ends',
      text: 'A bill that makes it becomes an Act. Most don’t, but that isn’t always the end: bills from 2027 can be picked up again in 2028.',
      yourPart: 'Thank the people who helped, or start getting ready for the next session.',
      help: {
        title: 'Find out why a bill stopped, and what’s still alive.',
        example: (
          <span className="flex flex-col gap-2">
            <strong className="text-lehua">Failed in committee</strong>
            No hearing was scheduled before the deadline.
            <strong className="border-t border-rule pt-2 text-alaea-800">The matching Senate bill, SB&nbsp;000, is still moving.</strong>
          </span>
        ),
        text: 'The tracker gives the reason in plain words. If the same bill was also filed in the other chamber, it points you there.',
      },
      ground: 'bg-kalo-100',
      tone: 'text-kalo',
    },
  };
}

function Negotiator({ name, chamber, children }: { name: string; chamber: Chamber; children: React.ReactNode }) {
  return (
    <span className="flex items-center justify-between gap-3">
      <span>
        <strong>{name}</strong>
        <br />
        <span className="text-ink-muted">{chamber} negotiator</span>
      </span>
      {children}
    </span>
  );
}

export const QUESTIONS: Word[] = [
  {
    term: 'Do I need to be an expert?',
    meaning: 'No. Committees hear from experts, but they also need to hear how a bill would affect your work, your family or your neighborhood.',
  },
  {
    term: 'What should I say?',
    meaning: 'Give your name, the bill number, and whether you support or oppose it. Then share one or two reasons from your own life. A few sentences is enough.',
  },
  {
    term: 'Do I have to go to the Capitol?',
    meaning: 'No. You can send written testimony at capitol.hawaii.gov with a free account. You can also ask to speak over Zoom. The tracker helps you write it and walks you through sending it.',
  },
  {
    term: 'How much warning will I get?',
    meaning: 'Sometimes only two or three days. Committees ask for testimony 24 hours before the hearing, so the tracker counts down to that time.',
  },
  {
    term: 'Is my testimony public?',
    meaning: 'Treat it as public. Leave out anything you wouldn’t want posted online, like your home address or phone number.',
  },
  {
    term: 'When does all this happen?',
    meaning: 'The session opens on the third Wednesday of January and usually ends in early May. Bills have to meet deadlines along the way, so the first weeks matter a lot.',
  },
  {
    term: 'Can I talk to a real person?',
    meaning: (
      <>
        Yes. The Legislature’s Public Access Room helps the public for free, in person, by phone or by email. It’s in Room 401 at the State Capitol, or call{' '}
        <a href="tel:+18085870478" className={LINK}>(808)&nbsp;587-0478</a>.
      </>
    ),
  },
];

/** The words people meet first. The opening one is shown open. */
export const WORDS: Word[] = [
  {
    term: 'Companion bill',
    meaning: 'The same bill, filed in both the House and the Senate. Each has its own number and moves separately, so if one stops, the other may still pass.',
  },
  {
    term: 'HB and SB',
    meaning: 'Where a bill started. HB means House bill and SB means Senate bill. The number is the order it was filed, not how important it is.',
  },
  {
    term: 'Draft (HD1, SD1, CD1)',
    meaning: 'A new version of the bill. HD is a House draft, SD is a Senate draft and CD comes from a conference committee. SD1 is the first Senate draft.',
  },
  { term: 'Hearing', meaning: 'A public meeting where a committee listens to people’s views on a bill, then decides what to do with it.' },
  { term: 'Testimony', meaning: 'What you tell a committee about a bill, in writing or out loud. You can support it, oppose it or just comment.' },
  { term: 'Committee chair', meaning: 'The legislator who runs a committee and decides which bills get a hearing. Without a hearing, a bill stops without a vote.' },
  { term: 'Deferred', meaning: 'The committee put off its vote. If a new date isn’t set, the bill usually stops there.' },
  { term: 'Crossover', meaning: 'When a bill has passed one chamber and moves to the other, where the review starts over.' },
];

export const MORE_WORDS: { title: string; words: Word[] }[] = [
  {
    title: 'The bill',
    words: [
      { term: 'Fiscal bill', meaning: 'A bill that spends money or changes how much the state takes in. Fiscal bills have different deadlines than regular bills. Near the end of the session, for example, they usually get a little longer.' },
      { term: 'Short form bill', meaning: 'A bill filed with a topic but almost no details, so the real text can be added later. Check it again before a hearing.' },
      { term: 'Carryover bill', meaning: 'A bill that didn’t pass in the first year of a two-year session and can continue in the second. Bills from 2027 carry over to 2028.' },
      { term: 'Defective date', meaning: 'An effective date set far in the future, like 2050, to keep the discussion going. It’s usually fixed before the bill passes.' },
      { term: 'Act', meaning: 'What a bill is called once it becomes law.' },
    ],
  },
  {
    title: 'The people and the hearings',
    words: [
      { term: 'Committee', meaning: 'A small group of legislators who review bills on one subject, like education or agriculture, before everyone votes.' },
      { term: 'Referral', meaning: 'The list of committees a bill has to get through. More committees means more hearings, and less time.' },
      { term: 'Joint referral', meaning: 'When two or more committees hear a bill together. It’s written with a slash, like HHS/AEN.' },
      { term: 'Committee report', meaning: 'The committee’s written explanation of how it voted and what it changed.' },
      { term: 'Conferees', meaning: 'The House and Senate members who write one final version when the two chambers disagree.' },
    ],
  },
  {
    title: 'The calendar',
    words: [
      { term: 'First, second and third reading', meaning: 'The three votes a bill needs from the full House or Senate. Most of the review happens in committees in between.' },
      { term: 'Lateral', meaning: 'The deadline for a bill to reach its last committee in the same chamber.' },
      { term: 'Decking', meaning: 'The deadline for a bill’s final wording to be ready, so members can read it before they vote.' },
      { term: 'Veto', meaning: 'When the Governor rejects a bill.' },
      { term: 'Override', meaning: 'When the Legislature passes a vetoed bill anyway. It takes two-thirds of each chamber.' },
      { term: 'Effective date', meaning: 'The day a law starts. It’s in the last section of the bill, and it can be later than the day it was signed.' },
      { term: 'Sine die', meaning: 'The last day of the session, from the Latin for “without a day.”' },
    ],
  },
];
