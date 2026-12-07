/**
 * Status chip colors for search result cards and recommendations.
 *
 * Uses the board's phase mapping (getLegislativePhase in
 * lib/bills/kanban-columns.ts), so a bill's status reads the same color here as
 * the column it would sit in. Chips use the phase's ink on its tint — the
 * Stamp pairs from the design system, all ≥5.6:1.
 */
import { getLegislativePhase, type LegislativePhase } from '@/lib/bills/kanban-columns';

export type StatusPhase = LegislativePhase;

export function getStatusPhase(status: string | null | undefined): StatusPhase {
  return getLegislativePhase(status);
}

const PHASE_CHIP_CLASSES: Record<StatusPhase, string> = {
  first: 'border-kai/40 bg-kai-100 text-kai',
  crossover: 'border-rule-strong bg-sand text-foreground',
  conference: 'border-rule-strong bg-uala-100 text-foreground',
  governor: 'border-olena-800/50 bg-olena-100 text-olena-800',
  enacted: 'border-kalo bg-kalo-100 text-kalo',
  vetoed: 'border-lehua bg-lehua-100 text-lehua',
};

export function getStatusChipClasses(status: string | null | undefined): string {
  return PHASE_CHIP_CLASSES[getStatusPhase(status)];
}
