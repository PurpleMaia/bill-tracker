'use client';

import { useMemo, type ReactNode } from 'react';
import type { BillDetails } from '@/types/legislation';
import { deriveBriefingFacts } from '@/lib/bills/bill-briefing-facts';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PenLine, GitCompare, ScrollText, Phone, Clock, AlertTriangle, Landmark } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { Term } from '@/components/ui/term';
import { resolveVersionTerm, resolveCommitteeTerm } from '@/lib/glossary/resolvers';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { committeeFullName, resolveContactCommitteeStep } from '@/lib/testimony/committees';
import { isEnacted } from '@/lib/bills/dead-bill';
import { REVIVAL_NOTE } from '@/lib/bills/dead-bill-explanation';
import type { DeadBillExplanation } from '@/lib/bills/dead-bill-explanation';
import { getColumnPhaseBg } from '@/lib/bills/kanban-columns';
import { NewTabHint } from '@/components/ui/new-tab-hint';

const STEP_ICON = { testimony: PenLine, diff: GitCompare, reports: ScrollText, contact: Phone } as const;

/** Label for one of the card's question-shaped sections. */
function SectionLabel({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{children}</h3>;
}

export function BillBriefing({
  bill,
  today,
  dead,
  deadExplanation,
  progressValue,
  progressStages,
  currentStageName,
  onNextStep,
  compact = false,
  description,
}: {
  bill: BillDetails;
  today: string;
  dead: boolean;
  deadExplanation: DeadBillExplanation | null;
  progressValue: number;
  progressStages: string[];
  currentStageName: string;
  onNextStep: (a: 'testimony' | 'diff' | 'reports' | 'contact') => void;
  /**
   * Preview for a bill the user hasn't tracked yet (opened from Find Bills):
   * just where it is and the hearing line. The detail tiles and next steps
   * matter once you follow a bill, so they're held back until it's tracked
   * (a failed bill still gets its "Bill failed" tile).
   */
  compact?: boolean;
  /** "What this bill does" — the lead of the card. */
  description?: ReactNode;
}) {
  const facts = useMemo(() => deriveBriefingFacts(bill, today), [bill, today]);
  const committeeNames = useCommitteeNames();
  // A bill signed into law reads as a positive terminal state — highlight
  // "Where it stands" with the same green the GOVERNOR SIGNED kanban column uses.
  const enacted = !dead && isEnacted(bill.current_bill_status);
  // The committee step the bill is sitting in now (one code, or both halves of
  // a joint referral). Null once it's out of committee, dead, or never referred;
  // archived sessions are over, so "currently in" would be misleading there.
  const currentCommittee = useMemo(
    () => (bill.archived ? null : resolveContactCommitteeStep({ ...bill, dead })),
    [bill, dead],
  );

  return (
    // One card answering, in reading order: what the bill does, where it is,
    // what has happened, and what you can do. Dashed rules split the answers;
    // no card-level heading, so the description is the first thing read.
    <section aria-label="Bill briefing" className="divide-y divide-dashed rounded-lg border bg-card [&>*]:p-4">
      {description}

      <div className="space-y-3">
      <SectionLabel>Where it&apos;s at</SectionLabel>
      {/* Progress through the legislative pipeline */}
      <div data-bill-tour="stage" className="!mt-0">
        <TooltipProvider delayDuration={100}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Progress value={progressValue} className="w-full h-1.5" />
            </TooltipTrigger>
            <TooltipContent><p>{currentStageName} ({Math.round(progressValue)}%)</p></TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <div className="hidden sm:flex justify-between text-xs text-muted-foreground mt-1">
          {progressStages.map((s) => <span key={s}>{s}</span>)}
        </div>
        <div className="sm:hidden text-xs text-muted-foreground mt-1">{currentStageName}</div>
      </div>

      {currentCommittee && currentCommittee.length > 0 && (
        <div data-bill-tour="current-committee" className="flex items-start gap-2.5 rounded-md border p-2.5">
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-primary/10 text-primary">
            <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-primary">
              {currentCommittee.length > 1 ? 'Currently in joint committees' : 'Currently in committee'}
            </h4>
            <p className="mt-0.5 text-[12.5px] text-foreground/90">
              {currentCommittee.map((code, i) => (
                <span key={code}>
                  {i > 0 && (i === currentCommittee.length - 1 ? ' and ' : ', ')}
                  {/* Name only once the lookup has it; the chip alone until then. */}
                  {committeeNames[code] && (
                    <span className="font-medium">{committeeFullName(code, committeeNames)} </span>
                  )}
                  <Term variant="chip" billId={bill.id} term={resolveCommitteeTerm(code, committeeNames)}>
                    {code}
                  </Term>
                </span>
              ))}
            </p>
          </div>
        </div>
      )}

      {/* Derived — always shown, no AI. A failed bill's standing tile below
          carries the explanation, so the testimony line is dropped there. */}
      {!dead && (
      <div
        className={cn(
          'flex items-start gap-2 rounded-md border p-2.5 text-[12.5px]',
          facts.testimony.urgent
            ? 'border-red-300 bg-red-50 text-red-700'
            : facts.testimony.open
              ? 'border-primary/30 bg-primary/5'
              : 'text-muted-foreground',
        )}
      >
        {facts.testimony.urgent ? <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" /> : <Clock className="mt-0.5 h-4 w-4 flex-none" />}
        <span>{facts.testimony.message}</span>
      </div>
      )}

      {(!compact || dead) && (
        <div
          data-bill-tour="standing"
          className={cn(
            'rounded-md border p-2.5',
            dead && 'border-red-300 bg-red-50',
            enacted && cn('border-green-700/30', getColumnPhaseBg(bill.current_bill_status)),
          )}
        >
          {/* Plain standing needs no heading under "Where it's at"; the two
              terminal states keep one because the label itself is the news. */}
          {(dead || enacted) && (
            <h4
              className={cn(
                'mb-1 text-xs font-semibold uppercase tracking-wide',
                dead ? 'text-red-700' : 'text-green-800',
              )}
            >
              {dead ? (deadExplanation?.heading === 'Where did this bill end up?' ? 'Where it ended' : 'Bill failed') : 'Signed into law'}
            </h4>
          )}
          {dead ? (
            <div className="space-y-1.5">
              <p className="text-xs text-red-600">
                {deadExplanation?.summary ?? 'This bill is no longer moving.'}
              </p>
              {deadExplanation?.missedDeadline && (
                <p className="text-xs text-red-600">
                  Missed deadline: <span className="font-semibold">{deadExplanation.missedDeadline.name}</span> · {deadExplanation.missedDeadline.date}
                </p>
              )}
              {/* The long-form explanation is desktop-only; on mobile the
                  summary + missed deadline say enough without eating the screen. */}
              {deadExplanation && (
                <div className="hidden sm:block space-y-1.5">
                  <p className="text-xs text-foreground/80">{deadExplanation.committeeExplanation}</p>
                  {deadExplanation.showRevivalNote && (
                    <p className="text-xs text-foreground/80">{REVIVAL_NOTE}</p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className={cn('text-xs', enacted ? 'text-green-900' : 'text-foreground/80')}>
              {facts.standing}
            </p>
          )}
        </div>
      )}
      </div>

      {!compact && (
      <div>
      <SectionLabel>What&apos;s happened</SectionLabel>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div data-bill-tour="version" className="rounded-md border p-2.5">
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">Latest version</h4>
          <p className="inline-flex items-center gap-1 text-xs text-foreground/80">
            {facts.latestVersionLabel ? (
              <>
                {facts.latestVersionHtml ? (
                  /* The label is a link here, so the link keeps the tap and a
                     sibling ⓘ carries the definition — never a button in an <a>. */
                  <a href={facts.latestVersionHtml} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{facts.latestVersionLabel}<NewTabHint /></a>
                ) : (
                  facts.latestVersionLabel
                )}
                <Term
                  variant="icon"
                  billId={bill.id}
                  term={resolveVersionTerm(facts.latestVersionLabel)}
                />
              </>
            ) : 'No versions on file.'}
          </p>
        </div>
        <div data-bill-tour="committees" className="rounded-md border p-2.5">
          {facts.atConference ? (
            <>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">Conference committee</h4>
              <p className="text-xs text-foreground/80">
                {/* At conference the negotiators are the conferees, not the committee
                    chairs — parsed from status updates. */}
                {facts.conferees.length > 0
                  ? facts.conferees.map((c, i) => (
                      <span key={`${c.chamber}-${c.surname}`}>
                        {i > 0 && ', '}
                        {c.surname}
                        {c.isChair && <span className="text-muted-foreground"> (Chair)</span>}
                      </span>
                    ))
                  : 'Conferees not yet appointed'}
              </p>
            </>
          ) : (
            <>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">Committee activity</h4>
              <p className="text-xs text-foreground/80">
            {/* Referrals stay tappable — an acronym is opaque. A joint referral
                (HHS/AEN) renders as ONE chip so it reads as a joint referral,
                not two independent committees. The heading does not. */}
                {facts.committeeReferrals.length > 0
                  ? facts.committeeReferrals.map((referral, i) => (
                      <span key={referral}>
                        {i > 0 && ', '}
                        <Term variant="chip" billId={bill.id} term={resolveCommitteeTerm(referral, committeeNames)}>
                          {referral}
                        </Term>
                      </span>
                    ))
                  : 'No committees'}
                {` · ${facts.reportCount} report(s)`}
              </p>
            </>
          )}
        </div>
      </div>
      </div>
      )}

      {compact && !dead && (
        // Desktop only: on phones the same pitch sits under the Track button.
        <p className="hidden text-xs text-muted-foreground sm:block">
          Track this bill to get email updates when it moves, see its committee activity and
          suggested next steps, and put its hearings on your calendar.
        </p>
      )}

      {!compact && facts.nextSteps.length > 0 && (
        <div>
          <SectionLabel>What you can do</SectionLabel>
          <div className="space-y-1.5">
            {facts.nextSteps.map((step, i) => {
              const Icon = STEP_ICON[step.action];
              return (
                <div key={i} className="flex items-start gap-2">
                  <Icon className="mt-0.5 h-3.5 w-3.5 flex-none text-primary" />
                  <span className="flex-1 text-[12.5px]">
                    {step.text}
                    {step.links?.map((link, j) => (
                      <span key={link.href}>
                        {j > 0 ? ' or ' : ' '}
                        <a href={link.href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                          {link.label}
                          <NewTabHint />
                        </a>
                      </span>
                    ))}
                    {step.links && step.links.length > 0 && '.'}
                  </span>
                  <Button variant="ghost" size="xs" className="flex-none px-2 text-primary" onClick={() => onNextStep(step.action)}>
                    Go
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
