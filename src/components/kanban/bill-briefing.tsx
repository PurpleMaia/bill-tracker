'use client';

import { useMemo, type ReactNode } from 'react';
import type { BillDetails } from '@/types/legislation';
import { deriveBriefingFacts } from '@/lib/bills/bill-briefing-facts';
import { Button } from '@/components/ui/button';
import { StageTrack } from '@/components/kanban/stage-track';
import { PenLine, GitCompare, ScrollText, Phone, Clock, AlertTriangle, Landmark, Users, FileText, ArrowRight } from 'lucide-react';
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
import { groupConfereesByRole, type ParsedConferee } from '@/lib/testimony/conferees';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';

const STEP_ICON = { testimony: PenLine, diff: GitCompare, reports: ScrollText, contact: Phone } as const;
/** The verb on each step's button, so the action reads without the sentence. */
const STEP_VERB: Record<keyof typeof STEP_ICON, string> = {
  testimony: 'Start',
  diff: 'Compare',
  reports: 'Read',
  contact: 'Contact',
};

/** Steps that leave the dialog for a flow, and so can take a dialog-supplied button. */
type ActionStep = 'testimony' | 'contact';
const isActionStep = (a: keyof typeof STEP_ICON): a is ActionStep => a === 'testimony' || a === 'contact';
/** Text for an action row added only because the dialog supplied its button. */
const EXTRA_STEP_TEXT: Record<ActionStep, string> = {
  testimony: 'Start drafting your testimony.',
  contact: 'Contact legislators about this bill.',
};

/** Label for one of the card's question-shaped sections. */
function SectionLabel({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{children}</h3>;
}

export function BillBriefing({
  bill,
  today,
  dead,
  deadExplanation,
  onNextStep,
  compact = false,
  description,
  companionInfo,
  actionButtons,
  footerAction,
}: {
  bill: BillDetails;
  today: string;
  dead: boolean;
  deadExplanation: DeadBillExplanation | null;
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
  /**
   * A dead bill whose companion lives on: shown in a yellow box in place of the
   * "Bill failed" reason (the proposal didn't fail, it moved to the other chamber).
   */
  companionInfo?: { heading: string; body: ReactNode } | null;
  /**
   * Mobile only. The dialog has no bottom action bar on phones, so What to do
   * is where Testimony and Contact live: each button given here replaces that
   * step's Go button, and when the facts didn't suggest the step (e.g. drafting
   * before a hearing is posted) a row is added so the action stays reachable.
   */
  actionButtons?: Partial<Record<ActionStep, ReactNode>>;
  /** Mobile only: Remove from board / Untrack, set apart at the end of What to do. */
  footerAction?: ReactNode;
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
  // Action rows the facts didn't suggest but the dialog supplied a button for.
  const extraSteps = (Object.keys(EXTRA_STEP_TEXT) as ActionStep[])
    .filter((action) => actionButtons?.[action] && !facts.nextSteps.some((s) => s.action === action))
    .map((action) => ({ text: EXTRA_STEP_TEXT[action], action, links: undefined }));
  const steps = [...facts.nextSteps, ...extraSteps];
  const showSteps = steps.length > 0;

  return (
    // One card answering, in reading order: what the bill does, where it is,
    // and what you can do. Dashed rules split the answers; no card-level
    // heading, so the description is the first thing read.
    <section aria-label="Bill briefing" className="divide-y divide-dashed rounded-lg border bg-card [&>*]:p-4">
      {description}

      <div className="space-y-3">
      <SectionLabel>Where it&apos;s at</SectionLabel>
      {/* Where the bill sits on the legislative path, section by section. */}
      <div data-bill-tour="stage" className="!mt-0">
        <StageTrack status={bill.current_bill_status} dead={dead} />
      </div>

      {(dead || enacted) && (
        <div
          data-bill-tour="standing"
          className={cn(
            'rounded-md border p-2.5',
            dead && !companionInfo && 'border-lehua/30 bg-lehua-100',
            dead && companionInfo && 'border-ochre/40 bg-ochre-soft',
            enacted && cn('border-kalo/30', getColumnPhaseBg(bill.current_bill_status)),
          )}
        >
          {/* The two terminal states get a box and a heading because the label
              itself is the news; plain standing reads under the tiles instead. */}
          {(
            <h4
              className={cn(
                'mb-1 text-xs font-semibold uppercase tracking-wide',
                companionInfo ? 'text-ochre' : dead ? 'text-lehua' : 'text-kalo',
              )}
            >
              {companionInfo ? companionInfo.heading : dead ? (deadExplanation?.heading === 'Where did this bill end up?' ? 'Where it ended' : 'Bill failed') : 'Signed into law'}
            </h4>
          )}
          {companionInfo ? (
            companionInfo.body
          ) : dead ? (
            <div className="space-y-1.5">
              <p className="text-xs text-lehua">
                {deadExplanation?.summary ?? 'This bill is no longer moving.'}
              </p>
              {deadExplanation?.missedDeadline && (
                <p className="text-xs text-lehua">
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
            <p className="text-xs text-kalo">{facts.standing}</p>
          )}
        </div>
      )}

      {/* Committees get their own full-width row (a referral list can run
          long); version and report share the row below. The committee tile is
          filled deep teal while it's the live answer to "who has this bill?". */}
      <div className="space-y-2">
        <div
          className={cn(
            // flex-wrap: the conference roster drops to its own full-width row
            // under the icon, so its table runs edge to edge in the tile.
            'flex min-w-0 flex-wrap items-start gap-x-2.5 gap-y-2 rounded-md border p-2.5',
            committee.highlight && 'border-primary bg-primary text-primary-foreground',
          )}
        >
          <span
            className={cn(
              'flex h-7 w-7 flex-none items-center justify-center rounded-full',
              committee.highlight ? 'bg-white/15 text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {committee.kind === 'conference'
              ? <Users className="h-3.5 w-3.5" aria-hidden="true" />
              : <Landmark className="h-3.5 w-3.5" aria-hidden="true" />}
          </span>
          {/* At conference the roster table sits on its own row below, so the
              heading line centers on the icon; referral pills stay top-aligned. */}
          <div className={cn('min-w-0 flex-1', committee.kind === 'conference' && 'self-center')}>
            <div className="flex items-center justify-between gap-2">
              <h4
                className={cn(
                  'text-xs font-semibold uppercase tracking-wide',
                  committee.highlight ? 'text-primary-foreground/80' : 'text-muted-foreground',
                )}
              >
                {committeeHeading(committee)}
              </h4>
              {committee.kind === 'conference' && facts.conferees.length > 0 && (
                <ChamberKey onFilled={committee.highlight} />
              )}
            </div>
            {committee.kind === 'conference' ? (
              facts.conferees.length === 0 && (
                <p className={cn('mt-0.5 text-[13px]', committee.highlight ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                  Conferees not yet appointed
                </p>
              )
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
                          // On the filled tile: quiet translucent pills, the active one white.
                          committee.highlight
                            ? active
                              ? 'border-white bg-white font-semibold text-primary'
                              : 'border-white/30 bg-white/10 text-primary-foreground/80'
                            : !active
                              ? 'border-border bg-muted/50 text-muted-foreground'
                              : committee.state === 'died'
                                ? 'border-lehua/30 bg-lehua-100 font-semibold text-lehua'
                                : 'border-primary bg-primary font-semibold text-primary-foreground',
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
                      committee.highlight
                        ? 'text-primary-foreground'
                        : committee.state === 'died'
                          ? 'text-lehua'
                          : 'text-foreground/90',
                    )}
                  >
                    {committee.state === 'died'
                      ? 'Died in '
                      : committee.state === 'scheduled'
                        ? 'Hearing scheduled in '
                        : committee.state === 'ended'
                          ? 'Session ended while in '
                          : 'Waiting on '}
                    {/* Full name once the lookup has it; the code until then. */}
                    <span className="font-semibold">{committeeFullName(committee.activeRef, committeeNames)}</span>
                  </p>
                )}
              </>
            )}
          </div>
          {committee.kind === 'conference' && facts.conferees.length > 0 && (
            <div className="w-full">
              <RosterRows conferees={facts.conferees} onFilled={committee.highlight} />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                    <a href={toPublicCapitolUrl(facts.latestVersionHtml)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{facts.latestVersionLabel}<NewTabHint /></a>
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
                    <a href={toPublicCapitolUrl(facts.latestReport.href)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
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

      {/* Plain standing (no failure, not law): readable text under the tiles,
          no box. A fiscal bill adds one sentence on why its deadlines differ. */}
      {!dead && !enacted && (
        <p data-bill-tour="standing" className="text-sm text-foreground/90">
          {facts.standing}
          {facts.fiscal && (
            <>
              {' '}This is a{' '}
              <Term slug="fiscal" variant="prose" billId={bill.id}>
                fiscal bill
              </Term>{' '}
              since it affects revenue, so it runs on different deadlines than other bills.
            </>
          )}
        </p>
      )}
      </div>

      {(showTestimony || showSteps || !!footerAction) && (
        // On mobile (actionButtons given) this is where the actions live, so the
        // spotlight tour's "Take action" step points here.
        <div className="space-y-3" data-bill-tour={actionButtons ? 'actions' : undefined}>
          <SectionLabel>What to do</SectionLabel>
          {/* A numbered path: each step is a row on a thin connecting line,
              ending in a button that names its action. The first step is the
              one to do now, so it gets the filled civic-action button; the
              rest are quieter but still read as buttons. */}
          {showSteps && (
            <ol className="!mt-0 relative space-y-2">
              <span aria-hidden className="absolute bottom-5 left-[15px] top-5 w-px bg-border" />
              {steps.map((step, i) => {
                const Icon = STEP_ICON[step.action];
                const actionButton = isActionStep(step.action) ? actionButtons?.[step.action] : undefined;
                const first = i === 0;
                return (
                  <li
                    key={i}
                    className={cn(
                      'relative flex items-center gap-3 rounded-lg border bg-card py-2 pl-2 pr-2 transition-colors',
                      first ? 'border-alaea/40 shadow-[0_1px_2px_hsl(var(--ink)/0.08)]' : 'border-border hover:border-alaea/30',
                    )}
                  >
                    <span
                      className={cn(
                        'relative z-[1] flex h-7 w-7 flex-none items-center justify-center rounded-full',
                        first ? 'bg-alaea text-paper-raised' : 'bg-alaea-100 text-alaea-800',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">Step {i + 1}</span>
                    </span>
                    <span className={cn('flex-1 text-[13px] leading-snug', first && 'font-semibold text-foreground')}>
                      {step.text}
                      {step.links?.map((link, j) => (
                        <span key={link.href}>
                          {j > 0 ? ' or ' : ' '}
                          <a href={link.href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">
                            {link.label}
                            <NewTabHint />
                          </a>
                        </span>
                      ))}
                      {step.links && step.links.length > 0 && '.'}
                    </span>
                    {actionButton ? (
                      // The dialog's button arrives filled; only the first step
                      // keeps that, so the next move stays the one that stands out.
                      <span
                        className={cn(
                          'flex-none',
                          !first && '[&>*:hover]:border-alaea [&>*:hover]:bg-alaea-100 [&>*:hover]:text-alaea-800 [&>*]:border-alaea/40 [&>*]:bg-card [&>*]:text-alaea-700',
                        )}
                      >
                        {actionButton}
                      </span>
                    ) : (
                      <Button
                        size="xs"
                        variant={first ? 'act' : 'outline'}
                        className={cn(
                          'group/go flex-none gap-1 px-2.5',
                          !first && 'border-alaea/40 font-semibold text-alaea-700 hover:border-alaea hover:bg-alaea-100 hover:text-alaea-800',
                        )}
                        onClick={() => onNextStep(step.action)}
                      >
                        {STEP_VERB[step.action]}
                        <ArrowRight className="h-3 w-3 transition-transform group-hover/go:translate-x-0.5" aria-hidden="true" />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {/* The testimony window, as a tinted note under the path: red when
              the deadline is close, light blue when open, grey when closed. A
              failed bill's standing tile carries the explanation instead. */}
          {showTestimony && (
            <div
              className={cn(
                'flex items-start gap-2 rounded-lg px-3 py-2 text-[12.5px]',
                showSteps ? '!mt-2.5' : '!mt-0',
                facts.testimony.urgent
                  ? 'bg-lehua-100 font-medium text-lehua'
                  : facts.testimony.open
                    ? 'bg-ulu-100 text-primary'
                    : 'bg-paper-sunk text-muted-foreground',
              )}
            >
              {facts.testimony.urgent
                ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" />
                : <Clock className="mt-0.5 h-3.5 w-3.5 flex-none" />}
              <span>{facts.testimony.message}</span>
            </div>
          )}

          {compact && !dead && (
            <p className="text-xs text-muted-foreground">
              Track this bill to comment on it, get email updates when it moves, and put its hearings on your calendar.
            </p>
          )}

          {footerAction && (
            // Set apart from the steps: it changes your board, not the bill.
            <div className="!mt-3 border-t border-dashed pt-2">{footerAction}</div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Chamber colors for conferee chips. A conference committee always mixes both
 * chambers, so chamber is encoded by color (keyed by {@link ChamberKey}) and
 * spelled out for screen readers. Leaders (Chair / Co-Chair / Vice-Chair) are
 * filled; plain conferees are outlined in the same hue.
 */
const CHAMBER_CHIP = {
  House: {
    swatch: 'border-sky-300 bg-sky-100',
    leader: 'border-sky-200 bg-sky-100 text-sky-900',
    conferee: 'border-sky-300 text-foreground/80',
    confereeOnFilled: 'border-sky-200/70 bg-white/10 text-primary-foreground',
  },
  Senate: {
    swatch: 'border-amber-300 bg-amber-100',
    leader: 'border-amber-200 bg-amber-100 text-amber-900',
    conferee: 'border-amber-300 text-foreground/80',
    confereeOnFilled: 'border-amber-200/70 bg-white/10 text-primary-foreground',
  },
} as const;

const CHAMBER_TITLE = { House: 'Representative', Senate: 'Senator' } as const;

/** "● House ● Senate" legend for the conferee chip colors. */
function ChamberKey({ onFilled, className }: { onFilled: boolean; className?: string }) {
  return (
    <ul
      aria-label="Chamber color key"
      className={cn(
        'flex flex-none items-center gap-2.5 text-[11px]',
        onFilled ? 'text-primary-foreground/80' : 'text-muted-foreground',
        className,
      )}
    >
      {(['House', 'Senate'] as const).map((chamber) => (
        <li key={chamber} className="flex items-center gap-1">
          <span aria-hidden="true" className={cn('h-2.5 w-2.5 rounded-full border', CHAMBER_CHIP[chamber].swatch)} />
          {chamber}
        </li>
      ))}
    </ul>
  );
}

/** One conferee as a chamber-colored chip: filled for leaders, outlined for conferees. */
function ConfereeChip({ conferee, onFilled }: { conferee: ParsedConferee; onFilled: boolean }) {
  const colors = CHAMBER_CHIP[conferee.chamber];
  const leader = conferee.role !== 'Conferee';
  return (
    <span
      title={`${CHAMBER_TITLE[conferee.chamber]} ${conferee.surname}`}
      className={cn(
        'inline-block rounded-full border px-2 py-0.5 text-[12px] leading-tight',
        leader ? cn('font-semibold', colors.leader) : onFilled ? colors.confereeOnFilled : colors.conferee,
      )}
    >
      <span className="sr-only">{CHAMBER_TITLE[conferee.chamber]} </span>
      {conferee.surname}
    </span>
  );
}

/** Small uppercase role label ("Chair", "Co-Chairs", "Conferees"). */
function roleLabelClass(onFilled: boolean): string {
  return cn('text-[11px] font-medium uppercase tracking-wide', onFilled ? 'text-primary-foreground/70' : 'text-muted-foreground');
}

/**
 * The role rows as a lined table: Chair, then Co-Chairs, then Vice-Chairs,
 * then Conferees. A shaded label column, ruled rows, and an outer border.
 */
function RosterRows({ conferees, onFilled }: { conferees: ParsedConferee[]; onFilled: boolean }) {
  return (
    <dl
      className={cn(
        'overflow-hidden rounded-md border divide-y',
        onFilled ? 'border-white/25 divide-white/25' : 'border-border divide-border',
      )}
    >
      {groupConfereesByRole(conferees).map((group) => (
        <div key={group.role} className="grid grid-cols-[5.75rem_1fr]">
          <dt
            className={cn(
              'flex items-center border-r px-2.5 py-1.5',
              onFilled ? 'border-white/25 bg-white/5' : 'border-border bg-muted/40',
              roleLabelClass(onFilled),
            )}
          >
            {group.label}
          </dt>
          <dd className="min-w-0 px-2.5 py-1.5">
            <ul className="flex flex-wrap gap-1">
              {group.members.map((c) => (
                <li key={`${c.chamber}-${c.surname}`}>
                  <ConfereeChip conferee={c} onFilled={onFilled} />
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Heading for the committee tile. */
function committeeHeading(panel: CommitteePanel): string {
  return panel.kind === 'conference' ? 'Conference Committee' : 'Committees';
}

type CommitteePanel =
  | { kind: 'conference'; highlight: boolean }
  | {
      kind: 'committees';
      /** Referral tokens in order, joints intact ("WLA/AEN"). */
      referrals: string[];
      /** The referral holding the bill now (or where it died); null when none. */
      activeRef: string | null;
      /** ended: an archived session closed with the bill still in committee. */
      state: 'waiting' | 'scheduled' | 'died' | 'ended' | null;
      highlight: boolean;
    };

/**
 * What the "Where it's at" committee tile shows — always something, so the
 * tile row keeps its shape. At conference: the conference committee. Otherwise
 * every referral, with the one the bill sits in (a live bill) or stalled in (a
 * failed one) marked active. Past its committees, none is active.
 */
function committeePanelState(bill: BillDetails, dead: boolean, atConference: boolean): CommitteePanel {
  const live = !dead && !bill.archived;
  if (atConference) return { kind: 'conference', highlight: live };

  const referrals = bill.committee_assignment ? parseCommittees(bill.committee_assignment) : [];
  // Stored current_committee is cleared on failure, so compute where a failed
  // bill stalled; otherwise prefer the stored step (computed live when absent,
  // which covers archived sessions too).
  const step = dead
    ? currentCommitteeStep({
        committeeAssignment: bill.committee_assignment,
        updates: bill.updates,
        billStatus: bill.current_bill_status || null,
        dead: false,
      })
    : resolveContactCommitteeStep({ ...bill, dead });
  const stepCodes = new Set((step ?? []).map((c) => c.toUpperCase()));
  const activeRef =
    stepCodes.size > 0
      ? (referrals.find((r) => r.split('/').some((c) => stepCodes.has(c.trim().toUpperCase()))) ?? null)
      : null;
  const state = !activeRef
    ? null
    : dead
      ? 'died'
      : !live
        ? 'ended'
        : /scheduled\d$/i.test(bill.current_bill_status ?? '')
        ? 'scheduled'
        : 'waiting';
  return { kind: 'committees', referrals, activeRef, state, highlight: state === 'waiting' || state === 'scheduled' };
}
