'use client';

import { ArrowLeft, ArrowRight, FileText, MapPin, RotateCcw, XCircle } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { PROGRESS_STAGES } from '@/lib/bills/progress-stages';
import { Button } from '@/components/ui/button';
import { HEADLINE, PAGE_WIDTH, TWO_COLUMNS } from '@/components/landing/layout';
import styles from '@/components/landing/landing.module.css';
import type { LearnStage } from './learn-content';

const LAST = PROGRESS_STAGES.length - 1;
/** Where a stage's circle sits along the bar, in percent. */
const place = (i: number) => ((i + 0.5) / PROGRESS_STAGES.length) * 100;

interface StageStepperProps {
  heading: React.ReactNode;
  stages: Record<string, LearnStage>;
  /** The stage on show, and how to change it. */
  at: number;
  onGo: (stage: number) => void;
  /** The bill the reader came from, marked at the stage it has reached. */
  bill: { number: string; dead: boolean; stageId: string | null } | null;
}

/**
 * The six stages as one panel under a progress bar. An example bill moves along
 * the bar with the reader; a real one (`/learn?bill=`) stays where it really is.
 * Each stage's id is on its step, so links like /learn#conference land on the bar.
 */
export function StageStepper({ heading, stages, at, onGo, bill }: StageStepperProps) {
  const title = (i: number) => stages[PROGRESS_STAGES[i].id].title ?? PROGRESS_STAGES[i].name;
  const billAt = bill ? PROGRESS_STAGES.findIndex((s) => s.id === bill.stageId) : at;
  const MarkerIcon = bill ? (bill.dead ? XCircle : MapPin) : FileText;

  return (
    <div className={cn('transition-colors duration-300 motion-reduce:transition-none', stages[PROGRESS_STAGES[at].id].ground)}>
      <div className={cn(PAGE_WIDTH, 'flex flex-col gap-8 py-14 min-[801px]:py-16')}>
        {heading}

        <div className="relative pt-10">
          {billAt >= 0 && (
            <span
              aria-hidden="true"
              // Kept inside the page at both ends of a narrow phone.
              style={{ left: `clamp(44px, ${place(billAt)}%, calc(100% - 44px))` }}
              className={cn(
                'absolute top-0 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 font-mono text-sm font-semibold text-white transition-[left] duration-500 ease-out motion-reduce:transition-none',
                bill?.dead ? 'bg-lehua' : 'bg-ulu'
              )}
            >
              <MarkerIcon className="h-3.5 w-3.5 shrink-0" />
              {bill?.number ?? 'HB 000'}
            </span>
          )}
          <span aria-hidden="true" style={{ left: `${place(0)}%`, right: `${place(0)}%` }} className="absolute top-[58px] h-2 rounded-full bg-ink/15">
            <span
              style={{ width: `${(at / LAST) * 100}%` }}
              className="block h-full rounded-full bg-ulu transition-[width] duration-500 ease-out motion-reduce:transition-none"
            />
          </span>
          <ol className="relative grid grid-cols-6">
            {PROGRESS_STAGES.map(({ id }, i) => (
              <li key={id} id={id} className="scroll-mt-32 md:scroll-mt-[124px]">
                <button
                  type="button"
                  aria-current={i === at ? 'step' : undefined}
                  onClick={() => onGo(i)}
                  className="group flex w-full flex-col items-center gap-1.5 rounded-md text-center text-[15px] leading-5 focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      'flex h-11 w-11 items-center justify-center rounded-full border-2 font-display text-lg font-extrabold transition-colors duration-300 group-focus-visible:ring-2 group-focus-visible:ring-ulu group-focus-visible:ring-offset-2 motion-reduce:transition-none',
                      i <= at ? 'border-ulu bg-ulu text-white' : 'border-ink-muted bg-paper-raised text-ink group-hover:border-ulu group-hover:bg-ulu-100',
                      i === at && 'ring-4 ring-ulu/25'
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className={cn('max-md:sr-only', i === at ? 'font-bold' : 'group-hover:underline')}>{title(i)}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <p aria-live="polite" className="sr-only">
          Stage {at + 1} of {LAST + 1}: {title(at)}
        </p>
        {/* All six share one cell, so the panel and the buttons under it never change place. */}
        <div className="grid">
          {PROGRESS_STAGES.map(({ id }, i) => (
            <div key={id} className={cn('col-start-1 row-start-1', i === at ? styles.fade : 'invisible')}>
              <Stage name={title(i)} stage={stages[id]} pin={bill?.stageId === id ? bill : null} />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          {/* Not `disabled`, which would drop the keyboard's place on reaching stage 1. */}
          <Button
            variant="outline"
            size="lg"
            aria-disabled={at === 0}
            className={cn(at === 0 && 'cursor-default opacity-50')}
            onClick={() => at > 0 && onGo(at - 1)}
          >
            <ArrowLeft aria-hidden="true" />
            Back
          </Button>
          <Button size="lg" onClick={() => onGo(at === LAST ? 0 : at + 1)}>
            {at === LAST ? 'Start again' : <span>Next<span className="max-sm:sr-only">: {title(at + 1)}</span></span>}
            {at === LAST ? <RotateCcw aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Stage({ name, stage, pin }: { name: string; stage: LearnStage; pin: { number: string; dead: boolean } | null }) {
  const { subtitle, text, yourPart, help, tone } = stage;
  const PinIcon = pin?.dead ? XCircle : MapPin;
  return (
    <div className={cn(TWO_COLUMNS, 'items-start gap-y-8')}>
      <div className="flex flex-col gap-4">
        {pin && (
          <p className={cn('flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-[15px] font-bold', pin.dead ? 'bg-lehua-100 text-lehua' : 'bg-ulu text-white')}>
            <PinIcon aria-hidden="true" className="h-4 w-4" />
            {pin.number} {pin.dead ? 'stopped here' : 'is here'}
          </p>
        )}
        <h3 className={cn(HEADLINE, 'text-[clamp(32px,3.4vw,42px)] leading-[1.1]')}>
          {name}
          <span className="mt-1 block text-[22px] font-bold leading-7 tracking-[-0.01em]">{subtitle}</span>
        </h3>
        <p className="max-w-[34em] text-pretty text-[19px] leading-[30px]">{text}</p>
        <p className="max-w-[34em] text-pretty text-[19px] leading-[30px]">
          <strong className={cn('block', tone)}>Where you come in</strong>
          {yourPart}
        </p>
      </div>
      <div className="flex flex-col gap-3.5 rounded-xl bg-paper-raised p-6 sm:p-8">
        <p className={cn('text-[15px] font-bold', tone)}>How the tracker helps</p>
        <h4 className={cn(HEADLINE, 'text-[26px] leading-8 tracking-[-0.015em]')}>{help.title}</h4>
        <div role="group" aria-label="Example from the tracker" className="rounded border border-rule bg-paper p-4 text-[15px] leading-[22px]">
          {help.example}
        </div>
        <p className="text-pretty text-[17px] leading-[27px]">{help.text}</p>
      </div>
    </div>
  );
}
