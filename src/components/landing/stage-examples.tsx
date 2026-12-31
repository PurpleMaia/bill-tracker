import {
  ArrowLeft, ArrowRight, Bold, Check, ChevronDown, CircleCheck, ExternalLink, FileText, Gavel, Info, Italic, Landmark, List, Mail,
  Megaphone, PenLine, Phone, Plus, Search, Sparkles, Underline,
} from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { BillNumber, CardAction, ExampleCard, FakeButton, Swap, WhyButton, delay } from './example-bits';
import styles from './landing.module.css';

/**
 * One short example of the tracker per stage. The times are seconds from the start.
 * Phones leave out the parts the story doesn't need (`max-sm:hidden`), so that each
 * example fits one screen with its words.
 */

const PANEL = 'rounded-xl border border-rule bg-paper-raised text-sm text-ink';

function Found({ children }: { children: string }) {
  return <span className="rounded-sm bg-alaea-100">{children}</span>;
}

/** The progress track on a search result, waiting for its first hearing. */
function Track() {
  return (
    <span className="mt-2 flex h-2.5 w-full max-w-40 items-center gap-1">
      {[4, 4, 3, 2].map((steps, phase) => (
        <span key={phase} className="flex items-center gap-px" style={{ flex: steps }}>
          {Array.from({ length: steps }, (_, n) =>
            phase === 0 && n === 1 ? (
              <span key={n} className="h-2.5 w-2.5 shrink-0 rounded-full bg-ulu" />
            ) : (
              <span key={n} className={cn('h-[5px] flex-1 rounded-sm', phase === 0 && n === 0 ? 'bg-ulu-300' : 'bg-white')} />
            )
          )}
        </span>
      ))}
    </span>
  );
}

export function SearchExample() {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-3 rounded-xl bg-olive-deep p-4 text-white sm:gap-4 sm:p-6">
        <div className="flex items-center gap-3 sm:gap-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static asset */}
          <img src="/icons/pages/find-bills.svg" alt="" className="h-[72px] w-[72px] shrink-0 rounded-xl bg-white p-1.5 max-sm:h-11 max-sm:w-11 max-sm:p-1" />
          <div>
            <strong className="font-display text-[clamp(20px,2.2vw,28px)] font-bold leading-tight tracking-[-0.02em]">Search Hawaiʻi legislation</strong>
            <span className="block max-sm:hidden">Find a bill, follow it, and speak up before the vote.</span>
          </div>
        </div>
        <div className="flex h-11 items-center gap-3 rounded border border-b-2 border-rule-strong bg-white px-4 text-[15px] text-ink">
          <Search className="h-[18px] w-[18px] text-ink-muted" />
          <span className="grid flex-1">
            <span className={cn('col-start-1 row-start-1 text-ink-muted', styles.out)} style={delay(0.4)}>
              Bill number, title or topic
            </span>
            <span className={cn('col-start-1 row-start-1 justify-self-start', styles.type)} style={delay(0.6)}>
              school meals
            </span>
          </span>
        </div>
      </div>
      <div className={cn(PANEL, 'overflow-hidden', styles.in)} style={delay(2)}>
        <div className="flex items-center justify-between gap-4 bg-ulu-100 px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <BillNumber>HB 000</BillNumber>
            <strong className="mt-0.5 text-ulu">Waiting for 1st hearing</strong>
            <Track />
          </div>
          <Swap
            at={3.4}
            className="min-w-[92px]"
            from={<FakeButton variant="outline" icon={Plus} className="w-full">Track</FakeButton>}
            to={
              <span className="flex h-8 items-center justify-end gap-1.5 font-semibold text-ulu">
                <Check className="h-4 w-4" />
                Tracked
              </span>
            }
          />
        </div>
        <div className="px-4 pb-4 pt-3">
          <strong className="font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]">
            <Found>School</Found> <Found>Meals</Found>
          </strong>
          <p className="mt-1">
            Requires free breakfast and lunch for all public <Found>school</Found> students, regardless of household income.
          </p>
        </div>
      </div>
    </div>
  );
}

function Step({ n, label, on }: { n: number; label: string; on?: boolean }) {
  return (
    <span className={cn('flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium', on ? 'bg-ulu text-white' : 'text-ink-muted')}>
      <span className="flex h-4 w-4 items-center justify-center rounded-full border border-current text-[11px]">{n}</span>
      {label}
    </span>
  );
}

export function TestimonyExample() {
  return (
    <div className="flex flex-col gap-3.5 text-sm">
      <ExampleCard
        className="w-full max-w-80 max-sm:max-w-none"
        trim={['summary']}
        number="HB 000"
        title="School Meals"
        summary="Requires free breakfast and lunch for all public school students."
        news={
          <Swap
            at={0.8}
            from={<><strong>3d ago</strong> · Sent to committee</>}
            to={<><strong>Hearing Wed, Feb 10, 9:30 AM</strong> with the Education Committee</>}
          />
        }
        action={
          <Swap
            at={1.4}
            from={<CardAction variant="act-outline" icon={Mail} label="Request a hearing" />}
            to={<CardAction variant="act" icon={PenLine} label="Write testimony" left="due in 36 hours" />}
          />
        }
      />
      <div className={cn(PANEL, 'flex flex-col gap-3 p-3.5 max-sm:p-2.5', styles.in)} style={delay(2.2)}>
        <div className="flex flex-wrap items-center gap-1 max-sm:hidden">
          <Step n={1} label="Write" on />
          <Step n={2} label="Review" />
          <Step n={3} label="Submit on Capitol site" />
        </div>
        <div className="rounded border border-rule">
          <div className="flex flex-wrap items-center gap-1 border-b border-rule px-2 py-1.5">
            <span className="mr-1 flex h-[30px] items-center gap-3.5 rounded border border-rule-strong px-2.5 text-[13px]">
              Paragraph
              <ChevronDown className="h-3.5 w-3.5" />
            </span>
            {[Bold, Italic, Underline, List].map((Icon, i) => (
              <span key={i} className="flex h-7 w-7 items-center justify-center">
                <Icon className="h-4 w-4" />
              </span>
            ))}
          </div>
          <div className="px-4 py-3 leading-[23px]">
            <span className={cn('block', styles.type)} style={delay(2.8)}>I support this bill because</span>
            <span className={cn('block', styles.type)} style={delay(3.9)}>no child should learn hungry.</span>
          </div>
        </div>
        <FakeButton variant="default" className="h-10 self-end px-4 max-sm:hidden">
          Next: Review
          <ArrowRight />
        </FakeButton>
      </div>
    </div>
  );
}

export function ChangesExample() {
  return (
    <div className={cn(PANEL, 'p-3.5 text-[15px] sm:p-6')}>
      <strong className="font-display text-lg font-extrabold leading-6 tracking-[-0.01em]">What changed in Senate Draft 1</strong>
      <div className="mt-3 flex flex-wrap items-center gap-2 max-sm:hidden">
        Compared with
        <span className="flex h-8 items-center gap-1.5 rounded border border-rule-strong px-3 text-sm font-semibold">
          House Draft 1
          <ChevronDown className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 max-sm:hidden">One section changed: it was edited.</p>
      <Swap
        at={3.4}
        className="mt-2 sm:mt-4"
        from={
          <span className="flex flex-col gap-3.5 pt-1.5">
            <span className="h-3 w-full rounded bg-rule" />
            <span className="h-3 w-2/3 rounded bg-rule" />
          </span>
        }
        to={
          <>
            <span className="block text-[17px] leading-[26px] max-sm:text-[15px] max-sm:leading-[21px]">
              Fewer students would get free meals. Only those who qualify for reduced prices are covered now.
            </span>
            <span className="text-[13px] text-ink-muted">Written by AI. Check the draft itself before you testify.</span>
          </>
        }
      />
      <div className="mt-4 flex flex-wrap gap-3 max-sm:hidden">
        <FakeButton variant="act" icon={FileText}>Read the report</FakeButton>
        <span className={cn('hidden sm:block', styles.out)} style={delay(2.6)}>
          <FakeButton variant="act-outline" icon={Sparkles}>Summarize changes</FakeButton>
        </span>
      </div>
      <p className="mt-3 leading-[21px] max-sm:text-sm sm:mt-6 sm:leading-[25px]">
        <strong>Section 2, edited</strong>
        <br />
        The department shall provide breakfast and lunch at no cost to{' '}
        <del className={cn('bg-lehua-100 px-0.5 text-lehua', styles.cut)} style={delay(0.7)}>all students</del>{' '}
        <ins className={cn('bg-kalo-100 px-0.5 text-kalo', styles.in)} style={delay(1.4)}>
          students who qualify for reduced-price meals
        </ins>{' '}
        in public schools.
      </p>
      <p className="mt-5 text-[13px] leading-[18px] text-ink-muted max-sm:hidden">Underlined words were added and struck words were removed.</p>
    </div>
  );
}

function Negotiator({ chamber, name }: { chamber: string; name: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-2 flex justify-between border-b border-rule pb-1.5 max-sm:text-[13px]">
        <strong>{chamber} negotiators</strong>
        <span className="rounded-full bg-ulu-100 px-2 text-[13px] font-medium text-ulu max-sm:hidden">1</span>
      </div>
      <div className="rounded border border-rule bg-white p-2.5 text-[13px] leading-[17px]">
        <div className="flex items-center gap-1.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-paper-sunk">
            <Gavel className="h-3 w-3" />
          </span>
          <span>
            <strong>{name}</strong>
            <br />
            <span className="text-ink-muted">Lead negotiator</span>
          </span>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1 max-sm:hidden">
          <FakeButton variant="default" icon={Mail} className="px-1.5 text-[13px]">Email</FakeButton>
          <FakeButton variant="outline" icon={ExternalLink} className="px-1.5 text-[13px]">Gmail</FakeButton>
        </div>
      </div>
    </div>
  );
}

function Reached({ name, how, at }: { name: string; how: string; at: number }) {
  return (
    <span className={cn('flex items-center gap-2', styles.in)} style={delay(at)}>
      <Check className="h-3 w-3 text-kalo" />
      <span>
        <span className="font-medium text-ink">{name}</span> · {how} · Today
      </span>
    </span>
  );
}

export function ContactExample() {
  const pill = 'flex h-6 items-center justify-center gap-1 rounded-full px-2.5 text-[13px] font-semibold';
  return (
    <div className="flex flex-col gap-3.5 text-sm text-ink">
      <div className="grid">
        <div
          className={cn(
            'col-start-1 row-start-1 flex flex-col items-center justify-center gap-2 rounded border border-dashed border-rule-strong/50 bg-white p-6 font-medium max-sm:p-3',
            styles.out
          )}
          style={delay(0.8)}
        >
          <Gavel className="h-8 w-8 text-ink-muted" />
          Negotiators not named yet
        </div>
        <div className={cn('col-start-1 row-start-1 grid gap-3.5 grid-cols-2 rounded-xl bg-paper p-4 max-sm:gap-2.5 max-sm:p-3', styles.in)} style={delay(0.8)}>
          <Negotiator chamber="House" name="Rep. Example" />
          <Negotiator chamber="Senate" name="Sen. Example" />
        </div>
      </div>
      <div className={cn(PANEL, 'overflow-hidden shadow-sm')}>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink/10 bg-uala-100 px-4 py-2">
          <BillNumber className="rounded-full bg-white px-2 py-0.5 text-[13px] text-ulu">HB 000</BillNumber>
          <span className="rounded-full bg-white px-2 text-[13px] font-semibold text-uala">Assigned</span>
          <Swap
            at={3.6}
            className="ml-auto"
            from={<span className={cn(pill, 'bg-alaea-100 text-alaea-800')}><Megaphone className="h-3.5 w-3.5" />Ask now</span>}
            to={<span className={cn(pill, 'bg-kalo-100 text-kalo')}><Check className="h-3.5 w-3.5" />Contacted</span>}
          />
        </div>
        <div className="flex flex-col gap-2 px-4 py-3">
          <strong className="font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em] text-uala">Kalo Farming</strong>
          <span className="font-medium">
            Contact negotiators{' '}
            <span className={cn('text-[13px] font-normal text-kalo', styles.in)} style={delay(3.6)}>· done</span>
          </span>
          <div className="rounded bg-paper-sunk px-3 py-2 text-[13px] text-ink-muted">
            <Reached name="Rep. Example" how="Email" at={2.2} />
            <Reached name="Sen. Example" how="Phone call" at={3.2} />
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-dashed border-rule pt-2.5 text-[13px] max-sm:hidden">
            <span className="flex items-center gap-1.5 font-semibold"><CircleCheck className="h-3.5 w-3.5" />Mark as contacted</span>
            <span className="flex items-center gap-1 font-medium text-ulu">Contact again<ArrowRight className="h-3.5 w-3.5" /></span>
          </div>
        </div>
      </div>
    </div>
  );
}

const SCRIPT = [
  { at: 0.5, text: 'Hi, my name is <your-name> and I’m a Hawaiʻi resident.' },
  { at: 1.4, text: 'I’m calling to respectfully ask the Governor to sign HB\u00a0000 into law.' },
  { at: 2.3, text: 'This bill passed the House and the Senate, and it matters to me. Thank you for your time.' },
];

export function GovernorExample() {
  return (
    <div className={cn(PANEL, 'overflow-hidden')}>
      <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3 max-sm:px-3 max-sm:py-2.5">
        <span className="flex items-center gap-2.5 font-bold">
          <ArrowLeft className="h-4 w-4 shrink-0" />
          Contact the Governor: HB&nbsp;000
        </span>
        <FakeButton variant="outline" icon={CircleCheck} className="px-2.5 text-[13px] max-sm:hidden">Mark as contacted</FakeButton>
      </div>
      <div className="flex flex-col gap-3.5 bg-paper p-4 max-sm:gap-2.5 max-sm:p-2.5">
        <div className="rounded border border-rule bg-white px-4 py-3.5 max-sm:hidden">
          <span className="flex items-center gap-1.5 text-lg font-semibold">
            <Landmark className="h-4 w-4 text-ulu" />
            Ask the Governor to sign
          </span>
          <span className="text-[15px]">This bill passed the Legislature and is with the Governor, who decides whether to sign or veto it.</span>
        </div>
        <div className="rounded border border-rule bg-white">
          <div className="flex border-b border-rule bg-paper">
            <span className="flex items-center gap-1.5 px-4 py-2.5 text-ink-muted max-sm:px-3 max-sm:py-2"><Mail className="h-4 w-4" />Message script</span>
            <span className="-mb-px flex items-center gap-1.5 border-b-2 border-ulu bg-white px-4 py-2.5 max-sm:px-3 max-sm:py-2"><Phone className="h-4 w-4" />Call script</span>
          </div>
          <div className="p-4 max-sm:p-2.5">
            <div className="flex flex-col gap-3.5 rounded border border-rule-strong px-3 py-2.5 font-mono font-medium leading-[22px] max-sm:gap-2 max-sm:p-2 max-sm:text-[13px] max-sm:leading-[18px]">
              {SCRIPT.map(({ at, text }) => (
                <span key={at} className={styles.in} style={delay(at)}>{text}</span>
              ))}
            </div>
          </div>
        </div>
        <div className={cn('rounded border border-rule bg-paper px-[18px] py-3.5 shadow-lift max-sm:px-3 max-sm:py-2', styles.in)} style={delay(3.9)}>
          <strong>Contact saved</strong>
          <span className="block max-sm:hidden">Marked the Governor’s office as contacted about HB&nbsp;000.</span>
        </div>
      </div>
    </div>
  );
}

export function OutcomeExample() {
  const sent = <><strong>4w ago</strong> · Sent to committee</>;
  return (
    <div className="grid items-start gap-3 text-sm text-ink sm:grid-cols-2">
      <div className="flex flex-col gap-3 max-sm:contents">
        <ExampleCard className="relative" trim={['news']} number="SB 000" title="Food Waste" summary="Helps stores donate food they can’t sell." tone="failed" status="Failed in committee" news={sent} note={<WhyButton className="max-sm:absolute max-sm:right-3 max-sm:top-1" />} />
        <div className={cn('max-sm:order-last', styles.in)} style={delay(2.6)}>
          <ExampleCard
            trim={['news']}
            number="HB 000"
            title="Farm Loans"
            summary="Lowers interest on loans for new farmers."
            tone="moving"
            status="Moving as SB 000"
            news={sent}
            note={<Info className="mt-2 h-5 w-5 self-end text-alaea-800 max-sm:hidden" />}
          />
        </div>
      </div>
      <div className={cn('overflow-hidden rounded border border-rule bg-white shadow-lift', styles.in)} style={delay(1)}>
        <p className="border-b border-ink/10 bg-lehua-100 px-4 pb-3 pt-4 text-[15px] font-semibold text-lehua max-sm:px-3 max-sm:py-2">Why did this bill fail?</p>
        <div className="flex flex-col gap-3.5 p-4 leading-[22px] max-sm:px-3 max-sm:py-2.5 max-sm:leading-5">
          <p>This bill failed because it was not scheduled for a hearing before its first committee deadline.</p>
          <p className="rounded border border-rule bg-paper px-3.5 py-3 max-sm:hidden">
            <span className="text-[13px] font-semibold text-ink-muted">Missed deadline</span>
            <br />
            <strong>First committee deadline</strong>
          </p>
          <p className="text-ink-muted max-sm:hidden">Bills that stop in committee can sometimes come back in a later session.</p>
        </div>
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-rule px-4 py-3 text-[13px] max-sm:hidden">
          <span className="text-ink-muted">Source: capitol.hawaii.gov</span>
          <span className="flex items-center gap-1 font-semibold text-ulu">Read full bill<ExternalLink className="h-3 w-3" /></span>
        </div>
      </div>
    </div>
  );
}
