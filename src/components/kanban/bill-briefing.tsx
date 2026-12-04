'use client';

import { useMemo, type ReactNode } from 'react';
import type { BillDetails } from '@/types/legislation';
import { deriveBriefingFacts } from '@/lib/bills/bill-briefing-facts';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PenLine, GitCompare, ScrollText, Phone, Clock, AlertTriangle, Landmark, Users, FileText } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { Term } from '@/components/ui/term';
import { resolveVersionTerm, resolveCommitteeTerm } from '@/lib/glossary/resolvers';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import {
  committeeFullName,
  currentCommitteeStep,
  resolveContactCommitteeStep,
} from '@/lib/testimony/committees';
import { isEnacted, parseCommittees } from '@/lib/bills/dead-bill';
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
  const committee = useMemo(
    () => committeePanelState(bill, dead, facts.atConference),
    [bill, dead, facts.atConference],
  );
  const showTestimony = !dead;
  const showSteps = facts.nextSteps.length > 0;

  return (
    // One card answering, in reading order: what the bill does, where it is,
    // and what you can do. Dashed rules split the answers; no card-level
    // heading, so the description is the first thing read.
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

      {/* Committee, version, report — left to right. The committee tile is
          tinted while it's the live answer to "who has this bill?". */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div
          className={cn(
            'flex min-w-0 items-start gap-2.5 rounded-md border p-2.5',
            committee.highlight && 'border-primary/40 bg-primary/5',
          )}
        >
          <span
            className={cn(
              'flex h-7 w-7 flex-none items-center justify-center rounded-full',
              committee.highlight ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
            )}
          >
            {committee.kind === 'conference'
              ? <Users className="h-3.5 w-3.5" aria-hidden="true" />
              : <Landmark className="h-3.5 w-3.5" aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <h4
              className={cn(
                'text-xs font-semibold uppercase tracking-wide',
                committee.highlight ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              {committeeHeading(committee)}
            </h4>
            {committee.kind === 'conference' ? (
              <p className="mt-0.5 text-[13px]">
                {/* At conference the people to reach are the conference chairs
                    (every conferee if none is flagged chair yet), not the
                    standing-committee chairs — parsed from status updates. */}
                {conferenceLeads(facts.conferees).length > 0
                  ? conferenceLeads(facts.conferees).map((c, i) => (
                      <span key={`${c.chamber}-${c.surname}`}>
                        {i > 0 && ', '}
                        <span className="font-semibold">{c.surname}</span>
                        <span className="text-muted-foreground"> ({c.chamber})</span>
                      </span>
                    ))
                  : <span className="text-muted-foreground">Conferees not yet appointed</span>}
              </p>
            ) : committee.referrals.length === 0 ? (
              <p className="mt-0.5 text-xs text-muted-foreground">Not referred to a committee yet</p>
            ) : (
              <>
                {/* Every referral in order; the one holding the bill is filled
                    (red if it died there), the rest stay quiet. A joint
                    referral ("WLA/AEN") is one pill. */}
                <ul className="mt-1 flex flex-wrap gap-1" aria-label="Committee referrals, in order">
                  {committee.referrals.map((ref) => {
                    const active = committee.activeRef === ref;
                    return (
                      <li
                        key={ref}
                        aria-current={active ? 'step' : undefined}
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[11px] leading-tight',
                          !active && 'border-border bg-muted/50 text-muted-foreground',
                          active && committee.state === 'died' && 'border-red-300 bg-red-50 font-semibold text-red-700',
                          active && committee.state !== 'died' && 'border-primary bg-primary font-semibold text-primary-foreground',
                        )}
                      >
                        <Term variant="chip" billId={bill.id} term={resolveCommitteeTerm(ref, committeeNames)}>
                          {ref}
                        </Term>
                      </li>
                    );
                  })}
                </ul>
                {committee.activeRef && (
                  <p
                    className={cn(
                      'mt-1.5 text-xs',
                      committee.state === 'died' ? 'text-red-700' : 'text-foreground/90',
                    )}
                  >
                    {committee.state === 'died' ? 'Died in ' : committee.state === 'scheduled' ? 'Hearing scheduled in ' : 'Waiting on '}
                    {/* Full name once the lookup has it; the code until then. */}
                    <span className="font-semibold">{committeeFullName(committee.activeRef, committeeNames)}</span>
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        <div data-bill-tour="version" className="flex min-w-0 items-start gap-2.5 rounded-md border p-2.5">
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-primary/10 text-primary">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-primary">Latest version</h4>
            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-foreground/90">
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
        </div>

        <div className="flex min-w-0 items-start gap-2.5 rounded-md border p-2.5">
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-primary/10 text-primary">
            <ScrollText className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-primary">Last report</h4>
            <p className="mt-0.5 inline-flex flex-wrap items-center gap-x-1 text-xs text-foreground/90">
              {facts.latestReport ? (
                <>
                  {facts.latestReport.href ? (
                    <a href={facts.latestReport.href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      {facts.latestReport.code}
                      <NewTabHint />
                    </a>
                  ) : (
                    facts.latestReport.code
                  )}
                  <Term variant="icon" slug="committee-report" billId={bill.id} />
                  {facts.latestReport.draft && (
                    <span className="text-muted-foreground">on {facts.latestReport.draft}</span>
                  )}
                </>
              ) : 'No reports yet.'}
            </p>
          </div>
        </div>
      </div>
      </div>

      {(showTestimony || showSteps) && (
        <div className="space-y-3">
          <SectionLabel>What to do</SectionLabel>
          {showSteps && (
            <div className="!mt-0 space-y-1.5">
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
          )}

          {/* Last in the list, borderless: open or closed, it is one more line
              about what you can do. A failed bill's standing tile carries the
              explanation instead. */}
          {showTestimony && (
            <div
              className={cn(
                'flex items-start gap-2 text-[12.5px]',
                showSteps ? '!mt-1.5' : '!mt-0',
                facts.testimony.urgent ? 'font-medium text-red-700' : !facts.testimony.open && 'text-muted-foreground',
              )}
            >
              {facts.testimony.urgent
                ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" />
                : <Clock className={cn('mt-0.5 h-3.5 w-3.5 flex-none', facts.testimony.open && 'text-primary')} />}
              <span>{facts.testimony.message}</span>
            </div>
          )}

          {compact && !dead && (
            // Desktop only: on phones the same pitch sits under the Track button.
            <p className="hidden text-xs text-muted-foreground sm:block">
              Track this bill to get email updates when it moves and put its hearings on your calendar.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** Heading for the committee tile. */
function committeeHeading(panel: CommitteePanel): string {
  return panel.kind === 'conference' ? 'Conference chairs' : 'Committees';
}

/** Conference chairs when any are flagged, else every appointed conferee. */
function conferenceLeads<T extends { isChair: boolean }>(conferees: T[]): T[] {
  const chairs = conferees.filter((c) => c.isChair);
  return chairs.length > 0 ? chairs : conferees;
}

type CommitteePanel =
  | { kind: 'conference'; highlight: boolean }
  | {
      kind: 'committees';
      /** Referral tokens in order, joints intact ("WLA/AEN"). */
      referrals: string[];
      /** The referral holding the bill now (or where it died); null when none. */
      activeRef: string | null;
      state: 'waiting' | 'scheduled' | 'died' | null;
      highlight: boolean;
    };

/**
 * What the "Where it's at" committee tile shows — always something, so the
 * tile row keeps its shape. At conference: the conference chairs. Otherwise
 * every referral, with the one the bill sits in (a live bill) or stalled in (a
 * failed one) marked active. Past its committees, none is active.
 */
function committeePanelState(bill: BillDetails, dead: boolean, atConference: boolean): CommitteePanel {
  const live = !dead && !bill.archived;
  if (atConference) return { kind: 'conference', highlight: live };

  const referrals = bill.committee_assignment ? parseCommittees(bill.committee_assignment) : [];
  // Stored current_committee is cleared on failure, so compute where a failed
  // bill stalled; a live bill prefers the stored step.
  const step = dead
    ? currentCommitteeStep({
        committeeAssignment: bill.committee_assignment,
        updates: bill.updates,
        billStatus: bill.current_bill_status || null,
        dead: false,
      })
    : live
      ? resolveContactCommitteeStep({ ...bill, dead })
      : null;
  const stepCodes = new Set((step ?? []).map((c) => c.toUpperCase()));
  const activeRef =
    stepCodes.size > 0
      ? (referrals.find((r) => r.split('/').some((c) => stepCodes.has(c.trim().toUpperCase()))) ?? null)
      : null;
  const state = !activeRef
    ? null
    : dead
      ? 'died'
      : /scheduled\d$/i.test(bill.current_bill_status ?? '')
        ? 'scheduled'
        : 'waiting';
  return { kind: 'committees', referrals, activeRef, state, highlight: state === 'waiting' || state === 'scheduled' };
}
