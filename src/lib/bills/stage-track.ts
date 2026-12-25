// The bill dialog's sectioned stage track: the legislative path split into
// sections (first chamber, crossover chamber, conference, Governor), each made
// of the concrete steps a bill clears inside it. Every step is done, current,
// failed or upcoming, so the bar shows where a bill is waiting and, for a failed
// bill, exactly where it stopped.
//
// Derived from bill_status alone (plus `dead`), so it agrees with the board.
// The status grammar allows at most three committees per chamber, which is
// why each chamber has three committee steps. A bill referred to fewer simply
// moves past the unused ones, and they read as done.
// PURE: no DB access.
import type { BillStatus } from '@/db/types';

export type StageStepState = 'done' | 'current' | 'failed' | 'upcoming';

export interface StageStepDef {
  id: string;
  /** Plain label for tooltips and screen readers. */
  label: string;
  /** Statuses that mean the bill is sitting at this step. */
  statuses: BillStatus[];
}

export interface StageSectionDef {
  id: 'first' | 'crossover' | 'conference' | 'governor';
  name: string;
  /** Compact label for the narrow column under the bar. */
  shortName: string;
  steps: StageStepDef[];
}

export const STAGE_TRACK: readonly StageSectionDef[] = [
  {
    id: 'first',
    name: 'First chamber',
    shortName: 'First chamber',
    steps: [
      { id: 'introduced', label: 'Introduced', statuses: [] },
      { id: 'committee1', label: '1st committee', statuses: ['introduced', 'scheduled1', 'deferred1'] },
      { id: 'committee2', label: '2nd committee', statuses: ['waiting2', 'scheduled2', 'deferred2'] },
      { id: 'committee3', label: '3rd committee', statuses: ['waiting3', 'scheduled3', 'deferred3'] },
    ],
  },
  {
    id: 'crossover',
    name: 'Crossover',
    shortName: 'Crossover',
    steps: [
      {
        id: 'xcommittee1',
        label: '1st committee',
        statuses: ['crossoverWaiting1', 'crossoverScheduled1', 'crossoverDeferred1'],
      },
      {
        id: 'xcommittee2',
        label: '2nd committee',
        statuses: ['crossoverWaiting2', 'crossoverScheduled2', 'crossoverDeferred2'],
      },
      {
        id: 'xcommittee3',
        label: '3rd committee',
        statuses: ['crossoverWaiting3', 'crossoverScheduled3', 'crossoverDeferred3'],
      },
      { id: 'xfloor', label: 'Final reading', statuses: ['passedCommittees'] },
    ],
  },
  {
    id: 'conference',
    name: 'Conference',
    shortName: 'Conference',
    steps: [
      { id: 'confAssigned', label: 'Conferees assigned', statuses: ['conferenceAssigned'] },
      { id: 'confHearing', label: 'Conference hearing', statuses: ['conferenceScheduled', 'conferenceDeferred'] },
      { id: 'confFloor', label: 'Final reading', statuses: ['conferencePassed'] },
    ],
  },
  {
    id: 'governor',
    name: 'Governor',
    shortName: 'Governor',
    steps: [
      { id: 'govDesk', label: "On the Governor's desk", statuses: ['transmittedGovernor', 'vetoList'] },
      { id: 'law', label: 'Became law', statuses: [] },
    ],
  },
];

const ENACTED: ReadonlySet<string> = new Set(['governorSigns', 'lawWithoutSignature']);

export interface StageTrackStep extends StageStepDef {
  state: StageStepState;
}

export interface StageTrackSection extends Omit<StageSectionDef, 'steps'> {
  steps: StageTrackStep[];
  /** The section holding the current (or failed) step. */
  active: boolean;
}

export interface StageTrack {
  sections: StageTrackSection[];
  /** The step the bill sits at (or stopped at); null once law or for an unknown status. */
  currentStep: (StageTrackStep & { sectionName: string }) | null;
  enacted: boolean;
}

/**
 * Place a bill on the track. Steps before the current one are done; the
 * current one is `current`, or `failed` when the bill is dead; the rest are
 * upcoming. An enacted bill is done end to end. An unknown or missing status
 * leaves every step upcoming.
 */
export function deriveStageTrack(status: string | null | undefined, dead: boolean): StageTrack {
  const enacted = !!status && ENACTED.has(status);
  const flat = STAGE_TRACK.flatMap((section) => section.steps.map((step) => ({ section, step })));
  const currentIdx = enacted
    ? flat.length
    : flat.findIndex(({ step }) => !!status && step.statuses.includes(status as BillStatus));

  let currentStep: StageTrack['currentStep'] = null;
  let i = 0;
  const sections = STAGE_TRACK.map((section) => {
    let active = false;
    const steps = section.steps.map((step) => {
      const idx = i++;
      const state: StageStepState =
        currentIdx < 0 || idx > currentIdx
          ? 'upcoming'
          : idx < currentIdx
            ? 'done'
            : dead
              ? 'failed'
              : 'current';
      const out = { ...step, state };
      if (state === 'current' || state === 'failed') {
        active = true;
        currentStep = { ...out, sectionName: section.name };
      }
      return out;
    });
    return { id: section.id, name: section.name, shortName: section.shortName, steps, active };
  });

  return { sections, currentStep, enacted };
}
