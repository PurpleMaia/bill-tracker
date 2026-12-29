// PURE: where someone can stand on a bill, for the testimony writer, the contact
// page and the bill details, so all three offer the same answers.
import type { TestimonyPosition } from '@/types/testimony';

export interface PositionChoice {
  value: TestimonyPosition;
  label: string;
  tone?: 'good' | 'danger';
}

export const POSITION_CHOICES: readonly PositionChoice[] = [
  { value: 'support', label: 'Support', tone: 'good' },
  { value: 'support_with_amendments', label: 'With changes', tone: 'good' },
  { value: 'oppose', label: 'Oppose', tone: 'danger' },
  { value: 'comments', label: 'Comments' },
];

/** The value as a position, or null when it isn't one: never a side nobody took. */
export function toPosition(value: unknown): TestimonyPosition | null {
  return POSITION_CHOICES.find((choice) => choice.value === value)?.value ?? null;
}

/** "You support it", "You oppose it": a person's own position, in a sentence. */
export const POSITION_SENTENCE: Record<TestimonyPosition, string> = {
  support: 'You support it',
  support_with_amendments: 'You support it with changes',
  oppose: 'You oppose it',
  comments: 'You have comments on it',
};
