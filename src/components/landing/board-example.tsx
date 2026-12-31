'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, CircleHelp, KanbanSquare, Mail, PenLine, Plus, Table2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { PhaseBar, type ColumnsInView } from '@/components/kanban/phase-bar';
import { BillNumber, CardAction, ExampleCard, FakeButton, WhyButton } from './example-bits';
import styles from './landing.module.css';

interface ExampleBill {
  title: string;
  number: 'HB 000' | 'SB 000';
  summary: string;
  column: string;
  status: string;
  /** The stage's color, the same on its column and its label. */
  tint: string;
  next?: string;
  action?: { label: string; icon: LucideIcon; urgent?: boolean; left?: string };
  contacted?: boolean;
  failed?: boolean;
  news: [when: string, what: string];
}

/**
 * Made-up bills, in the spreadsheet's order: closest deadline first. A bill that also
 * appears in the opening or the stage examples says the same things there.
 */
const BILLS: ExampleBill[] = [
  {
    title: 'School Meals', number: 'HB 000', summary: 'Requires free breakfast and lunch for all public school students.',
    column: 'First chamber', status: '1st hearing set', tint: 'bg-ulu-100 text-ulu', next: 'Hearing Wed, Feb 10, 9:30 AM',
    action: { label: 'Write testimony', icon: PenLine, urgent: true, left: 'due in 36 hours' }, news: ['Yesterday', 'Hearing set by the Education Committee'],
  },
  {
    title: 'Soil Health', number: 'HB 000', summary: 'Pays farmers who build healthy soil.',
    column: 'Crossover', status: 'Waiting for 1st hearing', tint: 'bg-sand text-alaea-800', next: 'Needs a hearing',
    action: { label: 'Request a hearing', icon: Mail, urgent: true, left: '2 days left' }, news: ['5d ago', 'Sent to committee'],
  },
  {
    title: 'Fishponds', number: 'HB 000', summary: 'Simplifies permits to restore loko iʻa.',
    column: 'Crossover', status: 'Waiting for 1st hearing', tint: 'bg-sand text-alaea-800', next: 'No hearing set',
    contacted: true, news: ['1w ago', 'Sent to committee'],
  },
  {
    title: 'Kalo Farming', number: 'HB 000', summary: 'Protects land and water for growing kalo.',
    column: 'Conference', status: 'In conference', tint: 'bg-uala-100 text-uala',
    action: { label: 'Contact negotiators', icon: Mail }, news: ['Yesterday', 'Negotiators named'],
  },
  {
    title: 'Food Hubs', number: 'SB 000', summary: 'Funds places where small farms pack and sell together.',
    column: 'Governor', status: 'With the Governor', tint: 'bg-alaea-100 text-alaea-800',
    action: { label: 'Ask the Governor to sign', icon: Mail }, news: ['3d ago', 'Sent to the Governor'],
  },
  {
    title: 'Senior Produce', number: 'SB 000', summary: 'Gives kūpuna vouchers for local produce.',
    column: 'Governor', status: 'With the Governor', tint: 'bg-alaea-100 text-alaea-800', contacted: true, news: ['4d ago', 'Sent to the Governor'],
  },
  {
    title: 'Composting', number: 'SB 000', summary: 'Creates grants for community composting.',
    column: 'First chamber', status: 'Failed in committee', tint: 'bg-lehua-100 text-lehua', failed: true, news: ['2d ago', 'Set aside by the committee'],
  },
];

const COLUMNS = [
  { phase: 'First chamber', step: '1st hearing set', ground: 'bg-ulu-100' },
  { phase: 'Crossover', step: 'Needs a hearing', ground: 'bg-sand' },
  { phase: 'Conference', step: 'Negotiating', ground: 'bg-uala-100' },
  { phase: 'Governor', step: 'On the desk', ground: 'bg-alaea-100' },
];

function BoardCard({ bill }: { bill: ExampleBill }) {
  const { action } = bill;
  return (
    <ExampleCard
      number={bill.number}
      title={bill.title}
      summary={bill.summary}
      trim={['summary', 'summary-when-short']}
      tone={bill.failed ? 'failed' : 'plain'}
      status={bill.failed ? bill.status : undefined}
      news={
        bill.next?.startsWith('Hearing') ? (
          <><strong>{bill.next}</strong> with the Education Committee</>
        ) : (
          <><strong>{bill.news[0]}</strong> · {bill.news[1]}</>
        )
      }
      note={
        bill.failed ? <WhyButton /> : bill.contacted ? <span className="mt-2 text-[13px] font-semibold text-kalo">Contacted</span> : null
      }
      action={action && <CardAction variant={action.urgent ? 'act' : 'act-outline'} icon={action.icon} label={action.label} left={action.left} />}
    />
  );
}

/** The real board's phase bar, fed the example columns. */
const STOPS = COLUMNS.map(({ phase }, i) => ({
  label: phase,
  start: i,
  columns: 1,
  bills: BILLS.filter((b) => b.column === phase).length,
  news: [0],
}));

/** Short laptop windows leave out the summaries and the button, so the bar shows with its board. */
function Board() {
  const board = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState<ColumnsInView>({ first: 0, last: 0, current: 0 });

  // Which columns are on screen, by the real board's rule (kanban-board.tsx):
  // more than 60% showing, and at the far end you are at the last one.
  const measure = useCallback(() => {
    const el = board.current;
    if (!el) return;
    const edge = el.getBoundingClientRect();
    const shown = Array.from(el.children).flatMap((column, i) => {
      const r = column.getBoundingClientRect();
      return Math.min(r.right, edge.right) - Math.max(r.left, edge.left) > r.width * 0.6 ? [i] : [];
    });
    if (!shown.length) return;
    const first = shown[0];
    const last = shown[shown.length - 1];
    const atEnd = el.scrollLeft > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    const current = atEnd ? last : first;
    setInView((was) => (was.first === first && was.last === last && was.current === current ? was : { first, last, current }));
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const jump = (i: number) => {
    const el = board.current;
    const column = el?.children[i];
    if (!el || !column) return;
    el.scrollTo({
      left: el.scrollLeft + column.getBoundingClientRect().left - el.getBoundingClientRect().left,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };

  return (
    <div className="flex h-full min-w-0 flex-col gap-2 text-ink">
      <div
        ref={board}
        role="group"
        aria-label="Example bills on a board. Scroll sideways to see every stage."
        tabIndex={0}
        onScroll={measure}
        className="grid min-h-0 flex-1 auto-cols-[calc(100%-2rem)] grid-flow-col grid-rows-[minmax(0,1fr)] gap-3 overflow-x-auto rounded-[18px] [scrollbar-width:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive max-sm:snap-x max-sm:snap-mandatory sm:auto-cols-[calc((100%-0.75rem)/2)] lg:auto-cols-[calc((100%-2.25rem)/3.4)] [&::-webkit-scrollbar]:hidden"
      >
        {COLUMNS.map(({ phase, step, ground }) => {
          const bills = BILLS.filter((b) => b.column === phase);
          return (
            <div key={phase} className={cn('flex flex-col overflow-hidden rounded-[18px] max-sm:snap-center', ground)}>
              <div className="flex justify-between gap-2 px-4 pb-1 pt-3">
                <span>
                  <span className="block text-[13px] font-semibold leading-[18px] text-ink-muted">{phase}</span>
                  <strong className="font-display text-lg font-extrabold leading-[22px] tracking-[-0.01em]">{step}</strong>
                </span>
                <span className="flex h-7 items-center gap-1.5">
                  <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-white text-[13px] font-semibold">{bills.length}</span>
                  <CircleHelp aria-hidden="true" className="m-1.5 h-4 w-4 text-ink-muted" />
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-2 max-sm:min-h-0 max-sm:overflow-y-auto [&>*]:shrink-0">
                {bills.map((bill) => <BoardCard key={bill.title} bill={bill} />)}
              </div>
              <div className="px-2 pb-2 pt-1 max-sm:hidden [@media(max-height:859px)]:hidden">
                <span className="flex h-10 items-center justify-center gap-1.5 rounded-b-xl rounded-t bg-white text-sm font-semibold text-ulu">
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Track bills at this stage
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="overflow-hidden rounded-xl max-sm:[&>nav]:px-1.5">
        <PhaseBar stops={STOPS} inView={inView} onJump={jump} />
      </div>
    </div>
  );
}

function StageLabel({ bill }: { bill: ExampleBill }) {
  return (
    <span className={cn('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-semibold leading-[18px]', bill.tint)}>
      {bill.status}
    </span>
  );
}

function News({ bill }: { bill: ExampleBill }) {
  return <><strong>{bill.news[0]}</strong> · {bill.news[1]}</>;
}

function Next({ bill }: { bill: ExampleBill }) {
  const { next, action, contacted } = bill;
  return (
    <>
      {next && <span className={cn('block', contacted ? 'text-ink-muted' : 'font-bold')}>{next}</span>}
      {action && (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {action.urgent ? (
            <FakeButton variant="act" className="h-7 px-2.5 text-[13px]">{action.label}</FakeButton>
          ) : (
            <span className="font-semibold text-alaea-800 underline underline-offset-[3px]">{action.label}</span>
          )}
          {action.left && <span className="text-[13px]">{action.left}</span>}
        </span>
      )}
      {contacted && <span className="block text-[13px] font-semibold text-kalo">Contacted</span>}
    </>
  );
}

function Spreadsheet() {
  const head = 'border-b border-rule bg-paper px-3 py-2 text-left text-[13px] font-bold text-ink-muted';
  const cell = 'border-b border-rule px-3 py-2.5 text-left align-top';
  return (
    <div className="h-full overflow-hidden rounded-xl bg-paper-raised text-sm text-ink max-sm:overflow-y-auto">
      <table aria-label="The same example bills as a spreadsheet" className="hidden w-full table-fixed border-separate border-spacing-0 min-[901px]:table">
        <thead>
          <tr>
            <th scope="col" className={cn(head, 'w-[116px] pl-4')}>Number</th>
            <th scope="col" className={head}>{BILLS.length} bills</th>
            <th scope="col" className={cn(head, 'w-[196px]')}>Stage</th>
            <th scope="col" aria-sort="ascending" className={cn(head, 'w-[252px] text-ink')}>
              <span className="inline-flex items-center gap-1">What’s next<ArrowUp aria-hidden="true" className="h-3.5 w-3.5" /></span>
            </th>
            <th scope="col" className={cn(head, 'w-[220px]')}>Latest update</th>
          </tr>
        </thead>
        <tbody>
          {BILLS.map((bill) => (
            <tr key={bill.title} className={bill.failed ? 'bg-lehua-50' : undefined}>
              <td className={cn(cell, 'pl-4')}><BillNumber className="text-ulu">{bill.number}</BillNumber></td>
              <th scope="row" className={cn(cell, 'font-normal')}>
                <strong className={cn('font-display text-base font-bold leading-[21px] tracking-[-0.01em]', bill.failed && 'text-ink-muted')}>{bill.title}</strong>
                <span className="block truncate text-[13px] text-ink-muted">{bill.summary}</span>
              </th>
              <td className={cell}>
                <StageLabel bill={bill} />
                {bill.column !== 'Governor' && <span className="mt-0.5 block pl-2.5 text-[13px] text-ink-muted">{bill.column}</span>}
              </td>
              <td className={cell}><Next bill={bill} /></td>
              <td className={cn(cell, 'pr-4')}><News bill={bill} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="min-[901px]:hidden">
        <p className="border-b border-rule bg-paper-raised px-4 py-2.5 font-bold max-sm:sticky max-sm:top-0 max-sm:py-1.5">{BILLS.length} bills</p>
        <ul>
          {BILLS.map((bill) => (
            <li key={bill.title} className={cn('border-b border-rule px-4 py-3 max-sm:py-2', bill.failed && 'bg-lehua-50')}>
              <span className="flex items-center justify-between gap-2">
                <BillNumber className="text-ulu">{bill.number}</BillNumber>
                <StageLabel bill={bill} />
              </span>
              <strong className={cn('mb-1 mt-0.5 block font-display text-[17px] font-bold leading-[22px]', bill.failed && 'text-ink-muted')}>{bill.title}</strong>
              {bill.failed ? <News bill={bill} /> : <Next bill={bill} />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const VIEWS = [
  { id: 'board', label: 'Board', Icon: KanbanSquare },
  { id: 'spreadsheet', label: 'Spreadsheet', Icon: Table2 },
] as const;

/** The tracker's two views of the same example bills, with a working switch. */
export function BoardExample() {
  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('board');
  return (
    <div className="flex flex-col gap-3 rounded-[18px] bg-ulu p-3 max-sm:flex-1 sm:gap-4 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="View your bills as" className="flex rounded bg-ulu-100 p-1">
          {VIEWS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={cn(
                'flex h-9 items-center gap-1.5 rounded-sm px-3.5 text-[15px] max-sm:px-2.5 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ulu focus-visible:ring-offset-2',
                view === id ? 'bg-ulu text-white' : 'text-ink'
              )}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        <p className="text-[15px] text-white max-sm:text-[13px]">
          Example bills<span className="max-sm:hidden">. HB is a House bill, SB is a Senate bill.</span>
        </p>
      </div>
      {/* Both views share one cell, so they are the same height and nothing below moves. On
          phones that is whatever the screen has left, and longer content scrolls inside. */}
      <div className="grid grid-cols-[minmax(0,1fr)] max-sm:min-h-0 max-sm:flex-[1_0_316px] max-sm:grid-rows-[minmax(0,1fr)]">
        {VIEWS.map(({ id }) => (
          <div key={id} className={cn('col-start-1 row-start-1 min-w-0', view === id ? styles.fade : 'invisible')}>
            {id === 'board' ? <Board /> : <Spreadsheet />}
          </div>
        ))}
      </div>
    </div>
  );
}
