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

function Wall({ from, to, stage, className }: { from: number; to: number; stage: number; className: string }) {
  return (
    <div aria-hidden="true" className={cn(PAGE_WIDTH)}>
      <div className={cn('grid gap-px overflow-hidden border border-white/20 bg-white/20', styles.wall, className)}>
        {SUBJECTS.slice(from, to).map((subject, n) => {
          const i = from + n;
          // Scatters which bills drop out, so the wall empties unevenly.
          const moving = (i * 13 + 31) % SUBJECTS.length < STAGES[stage].moving;
          return (
            <div
              key={subject}
              className={cn(
                'flex flex-col justify-center px-3 text-[17px] font-bold leading-[22px]',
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

/** The opening: a wall of bills that thins out, stage by stage, around the headline. */
export function Hero() {
  const [stage, setStage] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  const stop = useCallback(() => window.clearInterval(timer.current), []);

  useEffect(() => {
    // Nothing plays with reduced motion: show the wall partway through.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setStage(3);
      return;
    }
    let next = 1;
    timer.current = window.setInterval(() => {
      setStage(next);
      if (next === STAGES.length - 1) stop();
      next += 1;
    }, SECONDS_PER_STAGE * 1000);
    return stop;
  }, [stop]);

  return (
    <section className={cn('flex flex-col bg-ulu-900 text-white', styles.opening)}>
      <SiteNavRow />
      <div className="h-5 min-[801px]:h-[clamp(16px,2.6vh,28px)]" />
      <Wall from={0} to={14} stage={stage} className={styles.wallTop} />

      <div
        className={cn(
          PAGE_WIDTH,
          'flex flex-col justify-center gap-7 py-14 min-[801px]:gap-[clamp(16px,2.8vh,28px)] min-[801px]:py-[22px]',
          styles.openingText
        )}
      >
        <h1 className={cn(HEADLINE, 'text-[clamp(42px,5.6vw,74px)] font-extrabold leading-[0.98] tracking-[-0.035em]')}>
          <span className="block">Legislation shapes our community.</span>{' '}
          <span className="block">Don’t let a bill slip by.</span>
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-x-12 gap-y-6">
          <p className="text-pretty text-[clamp(21px,1.85vw,24px)] leading-[1.4]">
            See where every bill stands, and know when to speak up.
          </p>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
            <a
              href="#beta"
              className={cn(buttonVariants({ variant: 'act' }), 'h-auto px-7 py-[15px] text-[19px] focus-visible:ring-olive')}
            >
              Join the beta
            </a>
            <a
              href="#helps"
              className="rounded-sm py-2.5 font-bold underline underline-offset-4 hover:text-sky focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive"
            >
              See how the Hawaiʻi Bill Tracker helps
            </a>
          </div>
        </div>
      </div>

      <Wall from={14} to={35} stage={stage} className={styles.wallBottom} />

      <div className={cn(PAGE_WIDTH, 'flex flex-col gap-[18px] pb-16 pt-9 min-[801px]:gap-[clamp(10px,1.6vh,18px)] min-[801px]:pb-[clamp(16px,2.8vh,32px)] min-[801px]:pt-[clamp(16px,2.6vh,28px)]')}>
        <div role="group" aria-label="Move through the session" className="grid grid-cols-2 gap-2 sm:grid-cols-3 min-[801px]:grid-cols-6">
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
                'min-h-12 border-t-[3px] px-3 text-left text-[17px] font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive motion-reduce:transition-none',
                i === stage ? cn(tint, 'border-transparent text-ink') : 'border-ulu-300 text-white hover:bg-white/10'
              )}
            >
              {name}
            </button>
          ))}
        </div>
        <p className="text-pretty text-lg">
          Created by <strong>Hawaiʻi Food+ Policy</strong> and <strong>Purple Maiʻa Foundation’s ʻĀina Foundry</strong>
        </p>
      </div>
    </section>
  );
}
