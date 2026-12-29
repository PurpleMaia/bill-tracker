import type { TestimonyPosition } from '@/types/testimony';

/** One person's position on each bill they have one for, by bill id. */
export type BillPositions = Record<string, TestimonyPosition>;

export interface BillPositionInput {
  billId: string;
  /** Null takes it back. */
  position: TestimonyPosition | null;
}
