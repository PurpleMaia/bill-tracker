// PURE briefing-fact derivation — no DB, no AI. This is what lets the Bill
// Briefing render a useful summary when the user opts out of AI.
import type { BillDetails } from '@/types/legislation';
import type { BillStatus as DBBillStatus } from '@/db/types';
import { getTestimonyEligibility, isTestimonyUrgent } from '@/lib/testimony/testimony-eligibility';
import { getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { getNextDeadline, isFiscalBill, isEnacted, formatDeadlineStanding, parseCommittees } from '@/lib/bills/dead-bill';
import { COLUMN_DESCRIPTIONS, COLUMN_TITLES, isAwaitingHearing } from '@/lib/bills/kanban-columns';
import { formatBillStatusName } from '@/lib/core/utils';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { sortVersions, latestReport, parseVersionLabelFromReport } from '@/lib/versions/bill-versions';
import { parseCommitteeCodes } from '@/lib/testimony/committees';
import { parseConferees, isConferenceStatus, type ParsedConferee } from '@/lib/testimony/conferees';
import { GOVERNOR_CONTACT_OPTIONS, getGovernorStage } from '@/lib/legislators/governor-contact';

export interface BriefingStep {
  text: string;
  action: 'testimony' | 'diff' | 'reports' | 'contact';
  /** External links rendered after `text`, joined with "or" (e.g. the Governor's forms). */
  links?: ReadonlyArray<{ label: string; href: string }>;
}

export interface BriefingFacts {
  testimony: { open: boolean; urgent: boolean; message: string };
  standing: string;
  /** Referred to a money committee (FIN/WAM): fiscal deadlines apply. */
  fiscal: boolean;
  latestVersionLabel: string | null;
  latestVersionHtml: string | null;
  /** Flattened, de-duped codes — used for counts and next-step gating. */
  committeeCodes: string[];
  /** True at the conference contact stages — swaps committee display for conferees. */
  atConference: boolean;
  /** Conferees parsed from status updates; only populated at conference stage. */
  conferees: ParsedConferee[];
  /** Raw referral tokens with joints intact ("HHS/AEN" stays one entry) — used
   *  for display, so a joint referral reads as a joint referral. */
  committeeReferrals: string[];
  reportCount: number;
  /** Most recent committee report: its code ("SSCR2929"), the draft it
   *  reports on ("SD2"), and a link (HTML, else PDF). Null when none. */
  latestReport: { code: string; draft: string | null; href: string | null } | null;
  nextSteps: BriefingStep[];
}

// The enactment line opens with the Act ("Act 071, on 07/09/2025 (Gov. Msg.
// No. 1424)."); a bill that becomes law unsigned may lead with that sentence
// instead. Anchored so a passing mention of another Act elsewhere can't match.
const ACT_RE = /^\s*(?:Became law without the Governor.s signature,?\s*)?Act\s+0*(\d+)\b/i;

/**
 * The Act number a bill was enacted as, from the most recent status update
 * that carries one ("71" for "Act 071, …"; leading zeros dropped, as Acts are
 * cited). Scans every update rather than only the latest: notices like
 * "Received notice of passage…" routinely land after the Act line.
 */
export function parseActNumber(
  updates: ReadonlyArray<{ statustext: string; date: string }> | null | undefined,
): string | null {
  const newestFirst = [...(updates ?? [])].sort(
    (a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0),
  );
  for (const u of newestFirst) {
    const m = ACT_RE.exec(u.statustext);
    if (m) return m[1];
  }
  return null;
}

export function deriveBriefingFacts(bill: BillDetails, today: string): BriefingFacts {
  const status = bill.current_bill_status as DBBillStatus;
  const committeeAssignment = bill.committee_assignment || null;

  // Close testimony once THIS scheduled hearing has passed — not only at the
  // session's final deadline — so the briefing agrees with the card's
  // "Testimony closed" chip and the dialog's Write action.
  const testimonyDeadline = getTestimonyDeadline({
    billStatus: status,
    latestStatusText: bill.latest_update?.statustext ?? null,
    now: new Date(today + 'T00:00:00'),
  });
  const eligibility = getTestimonyEligibility({
    dead: bill.dead,
    billStatus: status,
    committeeAssignment,
    deadlines: deadlinesForYear(bill.year),
    today,
    hearingPassed: testimonyDeadline.hearingPassed,
    latestStatusText: bill.latest_update?.statustext ?? null,
    billYear: bill.year,
  });
  const urgent = eligibility.allowed && isTestimonyUrgent(status);
  // Lowercase the reason's leading letter so it reads as one sentence
  // ("Testimony is closed — the hearing has already been held.").
  const closedReason = eligibility.reason
    ? eligibility.reason.charAt(0).toLowerCase() + eligibility.reason.slice(1)
    : 'testimony is not currently being accepted';
  const testimony = {
    open: eligibility.allowed,
    urgent,
    message: eligibility.allowed
      ? urgent
        ? 'Testimony is open and a hearing is imminent. Submit as soon as possible.'
        : 'You can prepare testimony before a hearing is scheduled. Submit it once a hearing is set.'
      : `Testimony is closed! ${closedReason}.`,
  };

  // Where it stands: dead reason, the upcoming-deadline sentence (identical to
  // the card's countdown-chip tooltip), or a plain status line for terminal
  // statuses that have no upcoming deadline.
  const fiscal = committeeAssignment ? isFiscalBill(committeeAssignment) : false;
  let standing: string;
  if (bill.dead) {
    standing = 'This bill is no longer moving (marked failed).';
  } else {
    const next = committeeAssignment
      ? getNextDeadline(bill.bill_number, status, committeeAssignment, deadlinesForYear(bill.year), today)
      : null;
    if (next) {
      const daysAway = Math.ceil(
        (new Date(next.date + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) /
          86_400_000,
      );
      // Same verbiage as the kanban card's deadline chip tooltip (shared helper).
      standing = formatDeadlineStanding(next, daysAway, isAwaitingHearing(status));
    } else if (isEnacted(status)) {
      const act = parseActNumber(bill.updates);
      standing = act
        ? `This bill has passed and is now Act ${act}.`
        : 'This bill has passed and is now law.';
    } else {
      // Terminal statuses without an upcoming deadline: show the friendly board
      // title, never the raw enum value.
      const label = COLUMN_DESCRIPTIONS[status] ?? formatBillStatusName(status);
      // The fiscal note renders separately (the `fiscal` flag), and labels may
      // already end in a period — strip it so the sentence ends once.
      standing = `Currently ${label.toLowerCase().replace(/\.+$/, '')}.`;
    }
  }

  // Tolerate a bill whose versions/reports haven't loaded yet (plain Bill).
  const versions = Array.isArray(bill.versions) ? bill.versions : [];
  const reports = Array.isArray(bill.reports) ? bill.reports : [];
  const sorted = sortVersions(versions);
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const committeeCodes = parseCommitteeCodes(committeeAssignment);
  const atConference = isConferenceStatus(status);
  const conferees = atConference ? parseConferees(bill.updates) : [];
  const committeeReferrals = committeeAssignment ? parseCommittees(committeeAssignment) : [];

  // At conference the actionable step is contacting the appointed conferees —
  // foreground it. Elsewhere it's the committee chairs, shown after the reading
  // steps. Other steps (diff/reports) still appear when relevant.
  const nextSteps: BriefingStep[] = [];
  // A failed bill has no one left to contact at ANY stage — no committee,
  // conferee, Governor or override ask can move it — so it gets no contact step.
  const contactable = !bill.dead;
  // In the governor phase the committees are done with the bill. Until a final
  // veto the Governor's office is the contact left; after one, only a
  // legislative override can save it. Either leads the list.
  const governorStage = getGovernorStage(status, bill.updates);
  if (governorStage && contactable) {
    nextSteps.push(
      governorStage === 'vetoed'
        ? { text: "Urge legislators to override the Governor's veto.", action: 'contact' }
        : { text: 'Contact the Governor by either', action: 'contact', links: GOVERNOR_CONTACT_OPTIONS },
    );
  }
  // Only urge the conferees once some have actually been appointed (parsed from
  // the status text). Before that there is no one to contact — the contact page
  // shows an "awaiting appointment" state — so offering it as a next step would
  // dead-end the user.
  if (atConference && conferees.length > 0 && contactable) {
    nextSteps.push({
      text: 'Urge the conferees to reach agreement on this bill.',
      action: 'contact',
    });
  }
  if (testimony.open) {
    nextSteps.push({ text: 'Write and submit testimony on this bill.', action: 'testimony' });
  }
  if (versions.length >= 2) {
    nextSteps.push({ text: 'Compare the two most recent drafts to see what changed.', action: 'diff' });
  }
  if (reports.length > 0) {
    nextSteps.push({ text: `Review the ${reports.length} committee report(s).`, action: 'reports' });
  }
  // No point contacting committee chairs to schedule a hearing once the bill is
  // law (the process is over) or in conference (it has cleared its committees —
  // the actionable ask is urging the conferees, pushed above instead) or with
  // the Governor (the Governor step above replaces it).
  if (contactable && committeeCodes.length > 0 && !isEnacted(status) && !atConference && !governorStage) {
    // Once a hearing is on the calendar there is nothing left to ask the chair to
    // schedule; the useful call is to say where you stand before the vote.
    nextSteps.push({
      text: isTestimonyUrgent(status)
        ? 'Tell the committee chairs where you stand before the hearing.'
        : 'Contact the committee chairs to schedule a hearing.',
      action: 'contact',
    });
  }

  return {
    testimony,
    standing,
    fiscal,
    latestVersionLabel: latest?.label ?? null,
    latestVersionHtml: latest?.htmlLink ?? null,
    committeeCodes,
    atConference,
    conferees,
    committeeReferrals,
    reportCount: reports.length,
    latestReport: latestReportFact(reports),
    nextSteps,
  };
}

function latestReportFact(reports: BillDetails['reports']): BriefingFacts['latestReport'] {
  const r = latestReport(reports);
  if (!r) return null;
  const version = parseVersionLabelFromReport(r.label);
  const draft = version?.match(/_((?:SD|HD|CD)\d+)/)?.[1] ?? (version ? 'Introduced' : null);
  return {
    code: r.reportCode ?? r.label.split('_').pop() ?? r.label,
    draft,
    href: r.htmlLink ?? r.pdfLink ?? null,
  };
}
