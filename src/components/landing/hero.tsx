'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/core/utils';
import { buttonVariants } from '@/components/ui/button';
import { SiteNavRow } from './site-header';
import { HEADLINE, PAGE_WIDTH } from './layout';
import styles from './landing.module.css';

/** Made-up subjects, not real bills. The first 14 sit above the headline. */
const SUBJECTS = [
  'Food Hubs', 'Kalo Farming', 'Farm Loans', 'School Meals', 'Water Rights', 'Invasive Species', 'Food Waste',
  'Cottage Foods', 'Farm Housing', 'Fishponds', 'Senior Produce', 'Soil Health', 'School Gardens', 'Bus Routes',
  'Beach Access', 'Rent Relief', 'Teacher Pay', 'Solar Permits', 'Reef Safety', 'Rural Clinics', 'Child Care',
  'Trail Repair', 'Youth Jobs', 'Local Beef', 'Coffee Labels', 'Seed Banks', 'Wildfire Plans', 'Library Hours',
  'Safe Crossings', 'Elder Care', 'Pesticide Rules', 'Tool Libraries', 'Farm Internships', 'Honey Sales', 'Composting',
];

/** Each stage, its board tint, and how many of the 35 bills are still moving. */
const STAGES = [
  { name: 'Introduced', tint: 'bg-sky', moving: 35 },
  { name: 'First chamber', tint: 'bg-ulu-100', moving: 20 },
  { name: 'Crossover', tint: 'bg-sand', moving: 12 },
  { name: 'Conference', tint: 'bg-uala-100', moving: 8 },
  { name: 'Governor', tint: 'bg-alaea-100', moving: 6 },
  { name: 'Law', tint: 'bg-kalo-100', moving: 4 },
];

const SECONDS_PER_STAGE = 1.5;
/** Long enough to see how few bills are left before the wall lights back up. */
const SECONDS_ON_LAW = 2.5;

function Wall({ from, to, stage, className }: { from: number; to: number; stage: number; className: string }) {
  return (
    <div aria-hidden="true" className={PAGE_WIDTH}>
      <div className={cn('grid gap-px overflow-hidden border border-white/20 bg-white/20', styles.wall, className)}>
        {SUBJECTS.slice(from, to).map((subject, n) => {
          const i = from + n;
          // Scatters which bills drop out, so the wall empties unevenly.
          const moving = (i * 13 + 31) % SUBJECTS.length < STAGES[stage].moving;
          return (
            <div
              key={subject}
              className={cn(
                'flex flex-col justify-center px-3 text-[17px] font-bold leading-[22px] max-sm:px-2 max-sm:text-sm max-sm:leading-[18px]',
                styles.cell,
                moving ? cn(STAGES[stage].tint, 'text-ink') : 'bg-ulu-900 text-ulu-300'
              )}
            >
              <span className="font-mono text-[13px] font-semibold leading-[18px]">{i % 2 ? 'HB 000' : 'SB 000'}</span>
              {subject}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The opening: a wall of bills that thins out, stage by stage, around the headline.
 * It plays once, then rests on the whole wall lit, as if a new session is starting.
 */
export function Hero() {
  const [stage, setStage] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  const stop = useCallback(() => window.clearTimeout(timer.current), []);

  useEffect(() => {
    // Nothing plays with reduced motion: the wall is already how the animation ends.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const play = (next: number) => {
      const last = next === STAGES.length;
      timer.current = window.setTimeout(
        () => {
          setStage(last ? 0 : next);
          if (!last) play(next + 1);
        },
        (last ? SECONDS_ON_LAW : SECONDS_PER_STAGE) * 1000
      );
    };
    play(1);
    return stop;
  }, [stop]);

  return (
    <section className={cn('flex flex-col bg-ulu-900 text-white', styles.opening)}>
      <SiteNavRow />
      <div className="h-3 sm:h-5 min-[801px]:h-[clamp(16px,2.6vh,28px)]" />
      <Wall from={0} to={14} stage={stage} className={styles.wallTop} />

      <div
        className={cn(
          PAGE_WIDTH,
          'flex flex-col justify-center gap-3.5 py-3.5 max-sm:flex-auto max-sm:justify-evenly sm:gap-7 sm:py-14 min-[801px]:gap-[clamp(16px,2.8vh,28px)] min-[801px]:py-[22px]',
          styles.openingText
        )}
      >
        <h1 className={cn(HEADLINE, 'text-[clamp(42px,5.6vw,74px)] font-extrabold leading-[0.98] tracking-[-0.035em] max-sm:text-[9.8vw]')}>
          <span className="block">You know your community.</span>{' '}
          <span className="block">Help shape its laws.</span>
        </h1>
        <div className="flex flex-wrap items-center justify-between max-sm:contents gap-x-12 gap-y-4 sm:gap-y-6">
          <p className="max-w-[33em] text-pretty min-[1000px]:flex-1 text-[clamp(21px,1.85vw,24px)] leading-[1.4] max-sm:text-[17px]">
            Most bills fade out before they become law. The Hawaiʻi Bill Tracker helps you follow the ones you care about and have your say before it’s too late.
          </p>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
            <a
              href="#beta"
              className={cn(buttonVariants({ variant: 'act' }), 'h-auto px-7 py-[15px] text-[19px] max-sm:px-6 max-sm:py-3 max-sm:text-[17px] focus-visible:ring-olive')}
            >
              Join the beta
            </a>
            <a
              href="#helps"
              className="rounded-sm py-2.5 font-bold underline underline-offset-4 hover:text-sky focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive"
            >
              See how it works
            </a>
          </div>
        </div>
      </div>

      <Wall from={14} to={35} stage={stage} className={styles.wallBottom} />

      <div className={cn(PAGE_WIDTH, 'flex flex-col gap-1.5 pb-3 pt-2.5 sm:gap-[18px] sm:pb-16 sm:pt-9 min-[801px]:gap-[clamp(10px,1.6vh,18px)] min-[801px]:pb-[clamp(16px,2.8vh,32px)] min-[801px]:pt-[clamp(16px,2.6vh,28px)]')}>
        <div role="group" aria-label="Move through the session" className="relative grid grid-cols-6 gap-1 sm:grid-cols-3 sm:gap-2 min-[801px]:grid-cols-6">
          {STAGES.map(({ name, tint }, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={i === stage}
              onClick={() => {
                stop();
                setStage(i);
              }}
              className={cn(
                'min-h-11 border-t-[3px] px-3 text-left sm:min-h-12 text-[17px] font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive motion-reduce:transition-none',
                i === stage ? cn(tint, 'border-transparent text-ink max-sm:border-white max-sm:bg-transparent') : 'border-ulu-300 text-white hover:bg-white/10 max-sm:border-ulu-300/50'
              )}
            >
              <span className="max-sm:sr-only">{name}</span>
            </button>
          ))}
          {/* Six names don't fit across a phone: it shows only the current one, under the bar. */}
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-3 text-[15px] font-bold sm:hidden">
            Stage {stage + 1} of {STAGES.length}: {STAGES[stage].name}
          </span>
        </div>
        <p className="text-pretty text-lg max-sm:text-sm">
          Created by <strong>Hawaiʻi Food+ Policy</strong> and <strong>Purple Maiʻa Foundation’s ʻĀina Foundry</strong>
        </p>
      </div>
    </section>
  );
}
