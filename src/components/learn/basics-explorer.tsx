'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { BillNumber } from '@/components/landing/example-bits';
import styles from '@/components/landing/landing.module.css';
import { BASICS } from './learn-content';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ulu focus-visible:ring-offset-2';
/** The line under a picture that answers the last choice. Tall enough that answers don't move the page. */
const ANSWER = 'min-h-[54px] text-pretty text-[17px] leading-[27px]';

function Choice({ on, onClick, children }: { on?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-11 rounded border px-3.5 py-2 text-left text-[15px] font-semibold leading-5 transition-colors duration-150',
        on ? 'border-ulu bg-ulu text-white' : 'border-rule-strong bg-paper-raised hover:bg-ulu-100',
        FOCUS
      )}
    >
      {children}
    </button>
  );
}

function Answer({ id, className, children }: { id: string | number; className?: string; children: React.ReactNode }) {
  return (
    <p aria-live="polite" className={cn(ANSWER, className)}>
      <span key={id} className={cn('block', styles.fade)}>{children}</span>
    </p>
  );
}

const CARD_PARTS = [
  { look: <BillNumber className="text-ulu">HB 000</BillNumber>, says: 'The bill’s number. HB means it started in the House. SB means it started in the Senate.' },
  { look: <strong className="font-display text-xl font-bold leading-6 tracking-[-0.01em]">School Meals</strong>, says: 'The title: what the bill relates to. On the Capitol website, it usually reads “RELATING TO” and then the subject.' },
  { look: <span className="text-[15px] leading-[22px] text-ink-muted">Requires free breakfast and lunch for all public school students.</span>, says: 'The bill’s description. It tells you what the bill does.' },
  { look: <span className="block rounded bg-paper-sunk px-2.5 py-2 text-sm"><strong>Hearing Wed, Feb 10, 9:30 AM</strong></span>, says: 'The latest news, like a hearing you can speak at.' },
];

function BillPicture() {
  const [part, setPart] = useState(0);
  return (
    <>
      <p className="text-[15px] font-semibold text-ink-muted">Choose a part of the card.</p>
      <div className="flex w-full max-w-[380px] flex-col gap-1 rounded-xl border border-rule bg-paper-raised p-2 shadow-sm">
        {CARD_PARTS.map(({ look }, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={part === i}
            onClick={() => setPart(i)}
            className={cn('rounded-md px-2.5 py-2 text-left transition-colors duration-150', part === i ? 'bg-ulu-100 ring-2 ring-inset ring-ulu' : 'hover:bg-ulu-100/60', FOCUS)}
          >
            {look}
          </button>
        ))}
      </div>
      <Answer id={part}>{CARD_PARTS[part].says}</Answer>
    </>
  );
}

function ChambersPicture() {
  const [passed, setPassed] = useState({ House: false, Senate: false });
  const { House, Senate } = passed;
  const half = (name: 'House' | 'Senate', members: string, corners: string) => (
    <button
      type="button"
      aria-pressed={passed[name]}
      onClick={() => setPassed({ ...passed, [name]: !passed[name] })}
      className={cn('flex min-h-[190px] flex-col items-center justify-center gap-1 px-2 py-5 text-center transition-colors duration-300', corners, passed[name] ? 'bg-kalo text-white' : 'bg-ulu-100 hover:bg-ulu-100/60', FOCUS, 'focus-visible:z-10')}
    >
      <span className="font-display text-[28px] font-extrabold leading-9 tracking-[-0.02em]">{name}</span>
      <span className="text-[15px]">{members}</span>
      <span className={cn('mt-3 flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[15px] font-bold', passed[name] ? 'bg-white text-kalo' : 'bg-white text-ulu')}>
        {passed[name] && <Check aria-hidden="true" className="h-4 w-4" />}
        {passed[name] ? 'Passed' : 'Pass the bill'}
      </span>
    </button>
  );
  return (
    <>
      <p className="text-[15px] font-semibold text-ink-muted">Choose each half to pass the bill.</p>
      <div className="grid w-full max-w-[460px] grid-cols-2 gap-1">
        {half('House', '51 representatives', 'rounded-l-xl')}
        {half('Senate', '25 senators', 'rounded-r-xl')}
      </div>
      <Answer id={`${House}${Senate}`} className="min-h-[81px] max-[480px]:min-h-[108px]">
        {House && Senate
          ? 'Both passed it, but usually with different wording. Next they meet in conference to settle the changes. Only then does it go to the Governor.'
          : House || Senate
            ? `Halfway there. The ${House ? 'Senate' : 'House'} still has to pass it.`
            : 'A bill can start in either half, but it needs both.'}
      </Answer>
    </>
  );
}

/** Every committee the example bill is sent to, in order. The last one stops it, until the reader changes that. */
const COMMITTEES = ['Education', 'Agriculture', 'Finance'];
const LAST = COMMITTEES.length - 1;

function CommitteePicture() {
  /** How many committees have heard the bill so far. */
  const [heard, setHeard] = useState(0);
  const [lastPasses, setLastPasses] = useState(false);
  const done = heard > LAST;
  const stopped = done && !lastPasses;
  const startAgain = () => {
    setHeard(0);
    setLastPasses(false);
  };

  let next = { label: `Hold the ${COMMITTEES[heard]} hearing`, go: () => setHeard(heard + 1) };
  if (stopped) next = { label: `What if ${COMMITTEES[LAST]} passes it?`, go: () => setLastPasses(true) };
  else if (done) next = { label: 'Start again', go: startAgain };

  let answer = 'This bill was sent to three committees. Each one holds its own hearing, one after another.';
  if (stopped) answer = `${COMMITTEES[LAST]} deferred the bill, which means it put off its vote. Two committees said yes, but a bill needs all of them, so this one stops here.`;
  else if (done) answer = 'All three committees passed it. Now the bill can move on to a vote of the full House.';
  else if (heard > 0) answer = `${COMMITTEES[heard - 1]} passed it, so the bill moves on to ${COMMITTEES[heard]}.`;

  return (
    <>
      <p className="text-[15px] font-semibold text-ink-muted">Take the School Meals bill through its committees.</p>
      <ol className="flex w-full max-w-[460px] flex-col gap-1">
        {COMMITTEES.map((committee, i) => {
          const deferred = stopped && i === LAST;
          const passed = i < heard && !deferred;
          const here = i === Math.min(heard, LAST);
          return (
            <li
              key={committee}
              className={cn(
                'flex min-h-[84px] items-center justify-between gap-3 px-4 py-2.5 transition-colors duration-300 first:rounded-t-xl last:rounded-b-xl',
                deferred ? 'bg-lehua-100' : passed ? 'bg-kalo-100' : here ? 'bg-ulu-100' : 'bg-paper-sunk text-ink-muted'
              )}
            >
              <span>
                <strong className="block text-lg leading-6">{committee}</strong>
                <span className={cn('flex items-center gap-1.5 text-[15px] leading-6', deferred ? 'font-bold text-lehua' : passed && 'font-bold text-kalo')}>
                  {passed && <Check aria-hidden="true" className="h-4 w-4" />}
                  {deferred && <X aria-hidden="true" className="h-4 w-4" />}
                  {deferred ? 'Deferred' : passed ? 'Passed' : here ? 'Hearing next' : 'Waiting'}
                </span>
              </span>
              {here && (
                <span className={cn('rounded border border-rule bg-paper-raised px-2.5 py-1.5 text-sm font-semibold leading-5 text-ink shadow-sm', styles.fade)}>
                  <BillNumber className="block text-sm text-ulu">HB 000</BillNumber>
                  School Meals
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Choice onClick={next.go}>{next.label}</Choice>
        {stopped && <Choice onClick={startAgain}>Start again</Choice>}
      </div>
      <Answer id={`${heard}${lastPasses}`} className="min-h-[108px] min-[1180px]:min-h-[81px]">{answer}</Answer>
    </>
  );
}

const POSITIONS = [
  { name: 'Support', opens: 'I support HB\u00a0000.', why: 'My kids learn better when they’ve had lunch.' },
  { name: 'Oppose', opens: 'I oppose HB\u00a0000.', why: 'Our school kitchen can’t serve this many meals without more staff.' },
  { name: 'Comment', opens: 'I have comments on HB\u00a0000.', why: 'Please give small schools more time to get ready.' },
];

function TestimonyPicture() {
  const [position, setPosition] = useState(0);
  const { opens, why } = POSITIONS[position];
  return (
    <>
      <p className="text-[15px] font-semibold text-ink-muted">Choose what you think of the bill.</p>
      <div className="flex flex-wrap gap-2">
        {POSITIONS.map(({ name }, i) => (
          <Choice key={name} on={position === i} onClick={() => setPosition(i)}>{name}</Choice>
        ))}
      </div>
      <div aria-live="polite" className="flex min-h-[212px] w-full max-w-[460px] flex-col gap-2.5 rounded border border-rule bg-paper-raised px-5 py-4 text-[17px] leading-[27px] shadow-sm">
        <span>Aloha Chair and committee members,</span>
        <span key={position} className={styles.fade}><strong>{opens}</strong> {why}</span>
        <span>Mahalo,<br />Your name</span>
      </div>
      <p className="text-[17px] leading-[27px]">That’s enough. A few honest sentences count as testimony.</p>
    </>
  );
}

const SPEAKERS = [
  { who: 'A parent', says: 'My kids learn better when they’ve had lunch. Please pass this bill.' },
  { who: 'A cafeteria manager', says: 'I like the idea, but we would need more staff to serve everyone.' },
  { who: 'A farmer', says: 'Schools could buy more of this food from local farms like mine.' },
];

const HEARING_STEP = 'text-[15px] font-bold leading-6 text-ulu';

function HearingPicture() {
  const [speaker, setSpeaker] = useState(0);
  return (
    <>
      <ol className="flex w-full max-w-[460px] flex-col divide-y divide-rule overflow-hidden rounded-xl border border-rule bg-paper-raised text-[17px] leading-[26px]">
        <li className="px-4 py-3.5">
          <p className={HEARING_STEP}>Before the hearing</p>
          Submit your testimony by <strong>Tue, Feb 9, 9:30 AM</strong>, so the committee can read it.
        </li>
        <li className="flex flex-col gap-3 bg-ulu-100 px-4 py-3.5">
          <div>
            <p className={HEARING_STEP}>At the hearing</p>
            The <strong>Education Committee</strong> meets <strong>Wed, Feb 10, 9:30 AM</strong> and listens. Choose who speaks next.
          </div>
          <div className="flex flex-wrap gap-2">
            {SPEAKERS.map(({ who }, i) => (
              <Choice key={who} on={speaker === i} onClick={() => setSpeaker(i)}>{who}</Choice>
            ))}
          </div>
          <blockquote aria-live="polite" className="min-h-[52px] max-[480px]:min-h-[78px]">
            <span key={speaker} className={cn('block', styles.fade)}>“{SPEAKERS[speaker].says}”</span>
          </blockquote>
        </li>
        <li className="px-4 py-3.5">
          <p className={HEARING_STEP}>Then the committee decides</p>
          Its members pass the bill, change it or defer it. This decision is only for the Education Committee. The next committee holds its own hearing.
        </li>
      </ol>
    </>
  );
}

const VERSIONS = [
  { chamber: 'House', text: 'Free lunch for all students.' },
  { chamber: 'Senate', text: 'Free lunch for students who qualify.' },
];
const OUTCOMES = [
  { name: 'House version', final: VERSIONS[0].text },
  { name: 'Senate version', final: VERSIONS[1].text },
  { name: 'A bit of both', final: 'Free lunch for all young students, and for older students who qualify.' },
  { name: 'No agreement', final: null },
];

function ConferencePicture() {
  const [outcome, setOutcome] = useState(2);
  const { final } = OUTCOMES[outcome];
  return (
    <>
      <div className="grid w-full max-w-[460px] grid-cols-2 gap-1">
        {VERSIONS.map(({ chamber, text }) => (
          <p key={chamber} className="bg-ulu-100 px-4 py-3.5 text-[17px] leading-[26px] first:rounded-l-xl last:rounded-r-xl">
            <strong className="block text-[15px] leading-6 text-ulu">{chamber} version</strong>
            {text}
          </p>
        ))}
      </div>
      <p className="text-[15px] font-semibold text-ink-muted">Choose what they settle on.</p>
      <div className="flex flex-wrap gap-2">
        {OUTCOMES.map(({ name }, i) => (
          <Choice key={name} on={outcome === i} onClick={() => setOutcome(i)}>{name}</Choice>
        ))}
      </div>
      <div
        aria-live="polite"
        className={cn('min-h-[106px] w-full max-w-[460px] rounded-xl px-4 py-3.5 text-[17px] leading-[26px] transition-colors duration-300', final ? 'bg-kalo-100' : 'bg-lehua-100')}
      >
        <p key={outcome} className={styles.fade}>
          <strong className={cn('block text-[15px] leading-6', final ? 'text-kalo' : 'text-lehua')}>{final ? 'Final version' : 'No final version'}</strong>
          {final ?? 'The bill stops here, even though both the House and Senate passed it.'}
        </p>
      </div>
      <Answer id={final ? 'agreed' : 'stopped'}>
        {final
          ? 'The House and Senate each vote on this version. If both pass it, it goes to the Governor.'
          : 'They have to agree before the deadline.'}
      </Answer>
    </>
  );
}

/** One per entry of BASICS, in the same order. */
const PICTURES = [BillPicture, ChambersPicture, CommitteePicture, TestimonyPicture, HearingPicture, ConferencePicture];

/**
 * The basic words. Every meaning stays readable; choosing a word shows its
 * picture to try: beside the list on laptops, right under the word on phones.
 */
export function BasicsExplorer() {
  const [open, setOpen] = useState(0);
  const pressed = useRef<{ button: HTMLElement; top: number } | null>(null);

  // On phones the picture above closes as the next one opens. Keep the word that
  // was pressed where it was, instead of letting it slide off the screen.
  useLayoutEffect(() => {
    if (!pressed.current) return;
    const { button, top } = pressed.current;
    pressed.current = null;
    window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
  }, [open]);

  return (
    <ul className="grid grid-cols-1 gap-x-12 min-[960px]:grid-cols-2 min-[960px]:grid-rows-[repeat(6,auto)_1fr]">
      {BASICS.map(({ term, meaning }, i) => {
        const Picture = PICTURES[i];
        const on = open === i;
        return (
          <li key={term} className="contents">
            <div className={cn('relative border-t border-rule-strong/50 px-4 py-4 transition-colors duration-150 max-[959px]:-mx-4 min-[960px]:col-start-1', on ? 'bg-paper-raised' : 'hover:bg-paper-raised/60')}>
              <h3 className="text-xl font-bold leading-7">
                <button
                  type="button"
                  aria-expanded={on}
                  aria-controls={on ? 'basics-picture' : undefined}
                  onClick={(e) => {
                    if (on) return;
                    pressed.current = { button: e.currentTarget, top: e.currentTarget.getBoundingClientRect().top };
                    setOpen(i);
                  }}
                  className="flex w-full items-center justify-between gap-4 text-left before:absolute before:inset-0 focus-visible:outline-none focus-visible:before:ring-2 focus-visible:before:ring-inset focus-visible:before:ring-ulu"
                >
                  {term}
                  <ArrowRight aria-hidden="true" className={cn('hidden h-5 w-5 shrink-0 min-[960px]:block', on ? 'text-ulu' : 'text-ink-muted')} />
                  <ChevronDown aria-hidden="true" className={cn('h-5 w-5 shrink-0 text-ulu min-[960px]:hidden', on && 'rotate-180')} />
                </button>
              </h3>
              <p className="text-pretty pr-9 text-[17px] leading-[26px]">{meaning}</p>
            </div>
            {on && (
              <div
                id="basics-picture"
                role="group"
                aria-label={`Example: ${term}`}
                className={cn(
                  'flex flex-col items-start justify-center gap-4 bg-paper-raised p-4 pb-7 max-[959px]:-mx-4 min-[960px]:col-start-2 min-[960px]:row-span-full min-[960px]:row-start-1 min-[960px]:rounded-xl min-[960px]:p-10',
                  styles.fade
                )}
              >
                <Picture />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
