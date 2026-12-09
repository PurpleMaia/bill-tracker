/**
 * Status chip colors for search result cards and recommendations.
 *
 * Uses the board's phase mapping (getLegislativePhase in
 * lib/bills/kanban-columns.ts), so a bill's status reads the same color here as
 * the column it would sit in. Chips use the phase's ink on its tint (soft pills,
 * no border), all ≥5.0:1.
 */
import { getLegislativePhase, type LegislativePhase } from '@/lib/bills/kanban-columns';

export type StatusPhase = LegislativePhase;

export function getStatusPhase(status: string | null | undefined): StatusPhase {
  return getLegislativePhase(status);
}

const PHASE_CHIP_CLASSES: Record<StatusPhase, string> = {
  first: 'border-transparent bg-ulu-100 text-ulu',
  crossover: 'border-transparent bg-sand text-foreground',
  conference: 'border-transparent bg-uala-100 text-foreground',
  governor: 'border-transparent bg-alaea-100 text-alaea-800',
  enacted: 'border-transparent bg-kalo-100 text-kalo',
  vetoed: 'border-transparent bg-lehua-100 text-lehua',
};

export function getStatusChipClasses(status: string | null | undefined): string {
  return PHASE_CHIP_CLASSES[getStatusPhase(status)];
}
