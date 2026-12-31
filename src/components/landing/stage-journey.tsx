'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/core/utils';
import { buttonVariants } from '@/components/ui/button';
import { FadeIn } from './fade-in';
import { HEADLINE, PAGE_WIDTH, TWO_COLUMNS } from './layout';
import { ChangesExample, ContactExample, GovernorExample, OutcomeExample, SearchExample, TestimonyExample } from './stage-examples';
import styles from './landing.module.css';

const STAGES = [
  {
    name: 'Introduced',
    title: 'Find the bills that affect you.',
    text: 'A legislator files a bill, and it goes to a committee: a small group of legislators who focus on one subject, like education. Search in your own words or pick your topics, and the tracker recommends bills to follow.',
    Example: SearchExample,
    label: 'Example: someone searches for school meals, finds a bill, and tracks it.',
    ground: 'bg-paper',
  },
  {
    name: 'First chamber',
    title: 'Speak before the committee votes.',
    text: 'A hearing is a public meeting where a committee listens to what people think of a bill. What you tell them is called testimony. Most bills stop here because they never get a hearing. The tracker shows the date and your deadline, or who to ask for a hearing.',
    Example: TestimonyExample,
    label: 'Example: a hearing date appears on a bill, and someone writes testimony before the deadline.',
    ground: 'bg-ulu-100',
  },
  {
    name: 'Crossover',
    title: 'Make sure it’s still the bill you supported.',
    text: 'A bill that passes the House goes to the Senate, or the other way around. The review starts over, and the words often change. The tracker shows what was added or taken out, with an AI summary of those changes if you want one.*',
    note: 'AI is optional, and off until you turn it on. We host our own AI model, and your data is never used to improve it. Summaries of bills and reports are saved and shared with everyone, so one request helps the whole community and uses less energy.',
    Example: ChangesExample,
    label: 'Example: two drafts compared. Free meals change from all students to those who qualify, with an AI summary.',
    ground: 'bg-sand',
  },
  {
    name: 'Conference',
    title: 'Reach the people making the deal.',
    text: 'If the House and Senate passed different versions, a few legislators from each meet to settle on one. The tracker switches your contact list to them and remembers who you’ve reached.',
    Example: ContactExample,
    label: 'Example: the contact list changes to the House and Senate negotiators, and each one is marked contacted.',
    ground: 'bg-uala-100',
  },
  {
    name: 'Governor',
    title: 'Make the last call count.',
    text: 'The Governor can sign the bill, veto it, or let it become law without a signature. The tracker tells you when to call and gives you words to start with.',
    Example: GovernorExample,
    label: 'Example: a short call script appears, and the call to the Governor’s office is saved.',
    ground: 'bg-alaea-100',
  },
  {
    name: 'Law, or not',
    title: 'Know how it ended, and why.',
    text: 'Some bills become law, but most stop along the way. The tracker explains what happened, and tells you if a matching bill in the House or Senate is still moving.',
    Example: OutcomeExample,
    label: 'Example: one bill stopped because it never got a hearing, and another is still moving as a Senate bill.',
    ground: 'bg-kalo text-white',
  },
];

/**
 * Holds an example at its start until half of it is on screen (most of it on a
 * phone, where it sits under its words), then plays it.
 * It starts over once it has fully left. Until this runs, the finished example shows.
 */
function Example({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<'done' | 'armed' | 'run'>('done');

  useEffect(() => {
    if (!ref.current) return;
    const enough = window.matchMedia('(max-width: 639px)').matches ? 0.8 : 0.5;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) setPlay('done');
        else if (entry.intersectionRatio >= enough) setPlay('run');
        else setPlay((now) => (now === 'run' ? now : 'armed'));
      },
      { rootMargin: '80px 0px', threshold: [0, enough] }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} role="img" aria-label={label} className={cn(play !== 'done' && styles.armed, play === 'run' && styles.run)}>
      {children}
    </div>
  );
}

/** The six stages: what happens, how the tracker helps, and an example of each. */
export function StageJourney({ id }: { id: string }) {
  const list = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const update = () => {
      let current = 0;
      Array.from(list.current?.children ?? []).forEach((stage, i) => {
        if (stage.getBoundingClientRect().top < window.innerHeight * 0.45) current = i;
      });
      setAt(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <div id={id} className="relative">
      <div className="sticky top-0 z-20 bg-paper-raised shadow-sm">
        <div className={cn(PAGE_WIDTH, 'flex items-center gap-3 py-[5px] sm:gap-7 sm:py-2')}>
          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-7">
            <strong className="whitespace-nowrap text-[15px] leading-5 max-[359px]:text-[13px] sm:min-w-[230px] sm:text-[17px] sm:leading-7">
              Stage {at + 1} of {STAGES.length}: {STAGES[at].name}
            </strong>
            <div aria-hidden="true" className="grid grid-cols-6 gap-1 sm:flex-1">
              {STAGES.map(({ name }, i) => (
                <span
                  key={name}
                  className={cn(
                    'h-2 rounded-full max-sm:h-1.5 transition-colors duration-200 motion-reduce:transition-none',
                    i < at ? 'bg-ulu-300' : i > at ? 'bg-rule' : at === STAGES.length - 1 ? 'bg-kalo' : 'bg-alaea'
                  )}
                />
              ))}
            </div>
          </div>
          {/* The header, and its beta button, step aside for this bar. The ::after makes it easier to tap. */}
          <a
            href="#beta"
            className={cn(
              buttonVariants({ variant: 'act' }),
              'relative h-9 shrink-0 px-3 text-sm font-bold after:absolute after:-inset-x-1 after:-inset-y-1.5 max-[359px]:px-2 max-[359px]:text-[13px] sm:h-10 sm:px-4'
            )}
          >
            Join the beta
          </a>
        </div>
      </div>

      <ol ref={list}>
        {STAGES.map(({ name, title, text, note, Example: Picture, label, ground }, i) => (
          <li key={name} className={ground}>
            <FadeIn className={cn(PAGE_WIDTH, TWO_COLUMNS, 'items-center gap-y-5 py-5 max-sm:min-h-[calc(100svh-47px)] max-sm:content-center sm:gap-y-10 sm:py-14 min-[801px]:py-20')}>
              <div className="flex flex-col gap-2.5 sm:gap-5">
                <div className="flex flex-col gap-3">
                  {/* On phones the bar above already says it. */}
                  <p className="font-bold max-sm:sr-only">
                    {i + 1}. {name}
                  </p>
                  <h3 className={cn(HEADLINE, 'text-[clamp(36px,4vw,52px)] leading-[1.08] max-sm:text-[28px]')}>{title}</h3>
                </div>
                <p className="max-w-[29em] text-pretty text-xl leading-[31px] max-sm:text-[15px] max-sm:leading-[21px]">{text}</p>
                {note && (
                  <p className="mt-2 max-w-[38em] text-pretty border-t border-ochre/40 pt-4 text-[15px] leading-[23px] max-sm:mt-0 max-sm:border-0 max-sm:pt-0 max-sm:text-[13px] max-sm:leading-[17px]">* {note}</p>
                )}
              </div>
              <Example label={label}>
                <Picture />
              </Example>
            </FadeIn>
          </li>
        ))}
      </ol>
    </div>
  );
}
