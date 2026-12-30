'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { cn, todayHawaii } from '@/lib/core/utils';
import { PROGRESS_STAGES } from '@/lib/bills/progress-stages';
import { deriveBillStanding, type BillStanding } from '@/lib/bills/bill-standing';
import { getBillChamber } from '@/lib/bills/dead-bill';
import { data } from '@/lib/data-client';
import { useAuth } from '@/hooks/contexts/auth-context';
import { BetaSection, SourceLine } from '@/components/landing/beta-section';
import { FadeIn } from '@/components/landing/fade-in';
import { HEADLINE, NEXT_SESSION, PAGE_WIDTH, TWO_COLUMNS } from '@/components/landing/layout';
import { SiteHeader, SiteNavRow } from '@/components/landing/site-header';
import { BasicsExplorer } from './basics-explorer';
import { Disclosure } from './disclosure';
import { MORE_WORDS, QUESTIONS, WORDS, learnStages, type Chamber, type Word } from './learn-content';
import { StageStepper } from './stage-stepper';

const SECTION_HEADLINE = cn(HEADLINE, 'text-[clamp(38px,4.6vw,56px)] leading-[1.05]');
const LEAD = 'text-pretty text-xl leading-[31px]';
const SECTION = 'py-14 min-[801px]:py-20';
/** Clears the sticky header when a link lands here. */
const ANCHOR = 'scroll-mt-16 md:scroll-mt-[75px]';

/** The bill a reader came from (`/learn?bill=<id>`), and where it is now. */
interface FollowedBill {
  number: string;
  dead: boolean;
  /** A PROGRESS_STAGES id, or null when its status fits none of them. */
  stageId: string | null;
  standing: BillStanding | null;
  startsIn: Chamber;
}

/**
 * Failure is silent on purpose: the page explains the process either way, and an
 * error would only be noise for a reader who came for a definition.
 */
function useFollowedBill(): FollowedBill | null {
  const billId = useSearchParams().get('bill');
  const [bill, setBill] = useState<FollowedBill | null>(null);

  useEffect(() => {
    setBill(null);
    if (!billId) return;
    let cancelled = false;
    data.bills
      .getBillDetails({ billId })
      .then((found) => {
        if (cancelled || !found?.bill_number) return;
        const status = found.current_bill_status || '';
        setBill({
          // Without its draft codes: "SB2999 SD1 HD2" is SB2999.
          number: found.bill_number.split(' ')[0],
          dead: Boolean(found.dead),
          stageId: PROGRESS_STAGES.find((s) => s.statuses.includes(status))?.id ?? null,
          standing: deriveBillStanding(found, todayHawaii()),
          startsIn: getBillChamber(found.bill_number) === 'SB' ? 'Senate' : 'House',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [billId]);

  return bill;
}

const stageIndex = (id: string | null | undefined) => PROGRESS_STAGES.findIndex((s) => s.id === id);

function YourBill({ bill, onSeeStage }: { bill: FollowedBill; onSeeStage: () => void }) {
  const { number, dead, stageId, standing } = bill;
  return (
    <div className={cn('mt-4 max-w-[46em] rounded-xl border bg-paper-raised p-5 text-[17px] leading-[26px]', dead ? 'border-lehua/40' : 'border-rule')}>
      <p className="font-bold">
        {dead ? `${number} has stopped` : `Where ${number} is now`}
      </p>
      {!dead && standing && (
        <>
          <p>{standing.reason}</p>
          {standing.action && <p><strong>Next:</strong> {standing.action}</p>}
        </>
      )}
      {/* A bill the Governor vetoed did none of these. */}
      {dead && stageId !== 'governor' && <p>Most bills stop because a deadline passed, a chair never scheduled a hearing, or the committee put off its vote.</p>}
      {stageId ? (
        <a href={`#${stageId}`} onClick={onSeeStage} className="mt-2 inline-block font-bold text-ulu underline underline-offset-4">
          {dead ? 'See where it stopped' : 'Go to its stage'}
        </a>
      ) : (
        <p className="mt-2 text-ink-muted">We couldn’t match it to one of the stages below.</p>
      )}
    </div>
  );
}

function Answers({ items, openFirst, small }: { items: Word[]; openFirst?: boolean; small?: boolean }) {
  return (
    <div className="border-b border-rule-strong/50">
      {items.map(({ term, meaning }, i) => (
        <Disclosure
          key={term}
          startOpen={openFirst && i === 0}
          className="border-t border-rule-strong/50"
          buttonClassName={cn('flex w-full justify-between gap-4 py-3.5', small ? 'text-lg leading-[26px]' : 'text-xl leading-7')}
          label={term}
        >
          <p className={cn('text-pretty pb-5 pr-9', small ? 'text-[17px] leading-[26px]' : 'text-lg leading-7')}>{meaning}</p>
        </Disclosure>
      ))}
    </div>
  );
}

const ON_THIS_PAGE = [
  { href: '#basics', label: 'The basics' },
  { href: '#stages', label: 'The six stages' },
  { href: '#questions', label: 'Common questions' },
  { href: '#words', label: 'Words to know' },
];

/**
 * How a bill becomes law, and what a reader can do at each stage. Each stage's id
 * comes from PROGRESS_STAGES, because the glossary's "Learn more" links open it.
 */
export function LearnWalkthrough() {
  const { user } = useAuth();
  const bill = useFollowedBill();
  const first = bill?.startsIn ?? 'House';
  const second = first === 'House' ? 'Senate' : 'House';
  const stages = learnStages(first, second);

  const [stage, setStage] = useState(0);
  /** Set once the reader, or their link, has picked a stage. */
  const picked = useRef(false);
  const goToStage = (i: number) => {
    picked.current = true;
    setStage(i);
  };

  // A link to a #stage opens that stage. The page streams in after the browser has
  // already looked for the link's place, so a fresh load has to go there itself.
  useEffect(() => {
    const openLinkedStage = () => {
      const i = stageIndex(window.location.hash.slice(1));
      if (i >= 0) goToStage(i);
    };
    openLinkedStage();
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
    window.addEventListener('hashchange', openLinkedStage);
    return () => window.removeEventListener('hashchange', openLinkedStage);
  }, []);

  // Coming from a bill, start where that bill is.
  const billStage = stageIndex(bill?.stageId);
  useEffect(() => {
    if (billStage >= 0 && !picked.current) setStage(billStage);
  }, [billStage]);

  return (
    <div data-public-page className="bg-paper text-ink">
      <SiteHeader />
      <SiteNavRow />
      <main data-fades>
        <section className={cn(PAGE_WIDTH, 'flex flex-col gap-6 pb-14 pt-10 min-[801px]:pb-[72px] min-[801px]:pt-20')}>
          {(user || bill) && (
            <Link href="/find-bills" className="inline-flex items-center gap-1.5 self-start font-semibold text-ulu underline-offset-4 hover:underline">
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back to bills
            </Link>
          )}
          <h1 className={cn(HEADLINE, 'text-[clamp(42px,5.6vw,74px)] leading-none tracking-[-0.035em]')}>
            <span className="block">How a bill becomes law,</span> <span className="block">and where you come in.</span>
          </h1>
          <p className="max-w-[32em] text-pretty text-[21px] leading-8">
            You don’t need to be an expert, or go to the Capitol. Start with six basic words, then follow a bill from start to finish.
          </p>
          <nav aria-label="On this page" className="flex flex-wrap gap-x-7 gap-y-1">
            {ON_THIS_PAGE.map(({ href, label }) => (
              <a key={href} href={href} className="py-2 text-lg font-bold text-ulu underline underline-offset-4 hover:decoration-2">
                {label}
              </a>
            ))}
          </nav>
          {bill && <YourBill bill={bill} onSeeStage={() => goToStage(billStage)} />}
        </section>

        <section id="basics" className={cn('bg-paper-sunk', ANCHOR)}>
          <FadeIn className={cn(PAGE_WIDTH, SECTION, 'flex flex-col gap-10')}>
            <h2 className={SECTION_HEADLINE}>The basics</h2>
            <BasicsExplorer />
          </FadeIn>
        </section>

        <section id="stages" className={ANCHOR}>
          <FadeIn>
            <StageStepper
              stages={stages}
              at={stage}
              onGo={goToStage}
              bill={bill}
              heading={
                <div className={cn(TWO_COLUMNS, 'items-end gap-y-5')}>
                  <h2 className={SECTION_HEADLINE}>The six stages</h2>
                  <p className={LEAD}>
                    {bill
                      ? `Follow the path of ${bill.number}, which started in the ${first}.`
                      : 'Move a House bill forward, one stage at a time. Senate bills take the same path, starting in the Senate.'}
                  </p>
                </div>
              }
            />
          </FadeIn>
        </section>

        <section id="questions" className={cn('bg-paper-sunk', ANCHOR)}>
          <FadeIn className={cn(PAGE_WIDTH, TWO_COLUMNS, SECTION, 'items-start gap-y-8')}>
            <div className="flex flex-col gap-4">
              <h2 className={SECTION_HEADLINE}>New to this? So was everyone else.</h2>
              <p className={LEAD}>Common questions before a first testimony.</p>
            </div>
            <Answers items={QUESTIONS} openFirst />
          </FadeIn>
        </section>

        <section id="words" className={ANCHOR}>
          <FadeIn className={cn(PAGE_WIDTH, SECTION, 'flex flex-col gap-10')}>
            <div className={cn(TWO_COLUMNS, 'items-end gap-y-5')}>
              <h2 className={SECTION_HEADLINE}>Learn the words as you meet them.</h2>
              <p className={LEAD}>These are the ones you’ll see most. In the tracker, many are explained right where they appear.</p>
            </div>
            <div className={cn(TWO_COLUMNS, 'items-start')}>
              <Answers items={WORDS.slice(0, 4)} openFirst />
              <Answers items={WORDS.slice(4)} />
            </div>
            <Disclosure
              buttonClassName="inline-flex gap-3 rounded border border-rule-strong bg-paper-raised px-5 py-3"
              label={`${MORE_WORDS.reduce((count, group) => count + group.words.length, 0)} more words`}
            >
              <div className="grid items-start gap-x-12 gap-y-10 pt-9 md:grid-cols-3">
                {MORE_WORDS.map(({ title, words }) => (
                  <div key={title}>
                    <h3 className="pb-3.5 font-display text-2xl font-extrabold tracking-[-0.015em]">{title}</h3>
                    <Answers items={words} small />
                  </div>
                ))}
              </div>
            </Disclosure>
          </FadeIn>
        </section>
      </main>

      {user ? (
        <SourceLine className="text-ink-muted" />
      ) : (
        <BetaSection>
          <h2 className={cn(HEADLINE, 'text-[clamp(40px,4.4vw,56px)] leading-[1.02] max-sm:text-[34px]')}>
            <span className="block">Anyone can do this.</span> <span className="block">Try it this session.</span>
          </h2>
          <p className="max-w-[26em] text-pretty text-[21px] leading-8 max-sm:text-[17px] max-sm:leading-6">
            {NEXT_SESSION} <span className="max-sm:hidden">Join the beta, pick a bill you care about, and learn as you follow it.</span>
          </p>
        </BetaSection>
      )}
    </div>
  );
}
