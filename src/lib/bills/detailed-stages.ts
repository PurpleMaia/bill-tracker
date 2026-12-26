/**
 * The search page's Stage filter shows the 12 simplified stages by default, but
 * a simplified stage can expand to reveal the concrete statuses it groups —
 * "Hearing set" opens to "1st / 2nd / 3rd hearing set". This module is the pure data
 * behind that: for each expandable simplified stage, its concrete children.
 *
 * Derived from STATUS_TO_SIMPLIFIED — the same table the board and the search
 * DB query use — so the filter can never offer a child the query won't honor.
 * No DB access; safe for src/lib.
 */

import { STATUS_TO_SIMPLIFIED } from './kanban-columns';

/**
 * Hand-authored so the ORDER reads for a newcomer, rather than falling out of
 * object-key iteration. Only stages with more than one meaningful child appear
 * here; 1:1 stages (conference, governor, law) have no expansion. Children are
 * named by COLUMN_STEP_NAMES, like the board's columns.
 *
 * Deferred statuses are intentionally omitted as filter children: they collapse
 * into the scheduled columns on the board (STATUS_TO_SIMPLIFIED maps deferred1
 * -> simpleScheduled) and a "Deferred 1st" filter option would surface bills a
 * user thinks of as scheduled. The parent simplified stage still matches them.
 */
export const DETAILED_STAGE_CHILDREN: Record<string, string[]> = {
  simpleWaiting: ['introduced', 'waiting2', 'waiting3'],
  simpleScheduled: ['scheduled1', 'scheduled2', 'scheduled3'],
  simpleCrossoverWaiting: ['crossoverWaiting1', 'crossoverWaiting2', 'crossoverWaiting3'],
  simpleCrossoverScheduled: ['crossoverScheduled1', 'crossoverScheduled2', 'crossoverScheduled3'],
};

/**
 * Expand requested stage filter ids to the concrete bill_status values the DB
 * stores. A requested id is either a simplified group id (fans out to every
 * concrete status mapping to it) or a concrete status (used as-is). Deduped,
 * since a simplified parent and one of its children can both be selected.
 *
 * The single source of truth for stage→status expansion, shared by the search
 * DB query so the filter UI and the query agree on what a stage means.
 */
export function expandStagesToStatuses(stages: string[]): string[] {
  return Array.from(
    new Set(
      stages.flatMap((stage) =>
        stage in STATUS_TO_SIMPLIFIED
          ? [stage] // already a concrete status
          : Object.entries(STATUS_TO_SIMPLIFIED)
              .filter(([, simplified]) => simplified === stage)
              .map(([status]) => status),
      ),
    ),
  );
}

/** Whether a simplified stage id can expand to concrete children. */
export function hasDetailedChildren(stageId: string): boolean {
  return stageId in DETAILED_STAGE_CHILDREN;
}

/** Flat list of a stage's child concrete-status ids. */
export function detailedChildIds(stageId: string): string[] {
  return DETAILED_STAGE_CHILDREN[stageId] ?? [];
}

/**
 * The simplified stage a selection value belongs under, whether the value is
 * already a simplified id or one of its concrete children. Drives which accordion
 * groups start open (a child in the URL opens its parent). Returns null for an
 * unknown value.
 */
export function parentStageOf(value: string): string | null {
  if (value in DETAILED_STAGE_CHILDREN) return value;
  for (const [parent, children] of Object.entries(DETAILED_STAGE_CHILDREN)) {
    if (children.includes(value)) return parent;
  }
  // A concrete status with no authored child entry (e.g. a deferred status)
  // still belongs under its simplified stage per the shared mapping.
  return STATUS_TO_SIMPLIFIED[value] ?? null;
}
