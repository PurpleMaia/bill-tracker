import type { BillTracker } from '@/types/legislation';
import type { TestimonyChamber } from '@/lib/testimony/testimony-round';

/**
 * A testimony position. Mirrors the `testimonies.position` CHECK constraint
 * (`support | oppose | support_with_amendments | comments`). Defined here — not imported from generated
 * `@/db/types` — because in some environments the column is a text+CHECK
 * column rather than a Postgres enum, so kysely-codegen types it as plain
 * `string` and emits no enum. This is the app's canonical source for the type.
 */
export type TestimonyPosition = 'support' | 'oppose' | 'support_with_amendments' | 'comments';

/** Which hearing round a testimony is for (null on testimonies written before rounds existed). */
export interface TestimonyRoundFields {
  chamber: TestimonyChamber | null;
  /** Committee step ("AGR", "AGL/WTL"); null for conference or unknown. */
  committee: string | null;
  /** Display label: "House · AGR", "Conference", "Earlier testimony". */
  label: string;
}

/** One of a user's testimonies for a bill — one per hearing round (already unwrapped for the client). */
export interface TestimonyDraft extends TestimonyRoundFields {
  id: string;
  billId: string;
  authorName: string;
  organization: string;
  /** Null until the writer says where they stand. */
  position: TestimonyPosition | null;
  /** Tiptap document JSON ({ type: 'doc', content: [...] }). */
  contentJson: unknown;
  updatedAt: string | null;
  /** When the user marked this testimony as submitted on the capitol site. */
  submittedAt: string | null;
  /** Display name of the org member who wrote it. */
  writtenBy: string;
  /** The caller wrote it. */
  mine: boolean;
  /** The caller may edit it and mark it submitted (its author, or an admin of its org). */
  canEdit: boolean;
  /** Name of the org it is shared with; null while only its author can see it. Set when it is started. */
  sharedWith: string | null;
}

/** Per-bill testimony progress for the current user, for the bill's current hearing round (board badges). */
export interface TestimonyStatus {
  billId: string;
  submitted: boolean;
}

/**
 * Per-bill testimony from the caller's org teammates (not the caller), for the
 * bill's current hearing round (board badges). A teammate is listed once per bill: under `submittedBy` when
 * it is submitted, else under `draftingBy`.
 */
export interface TeamTestimonyStatus {
  billId: string;
  submittedBy: string[];
  draftingBy: string[];
}

/**
 * A tracked bill with a hearing scheduled where the user has not started a
 * testimony yet — surfaced under the "To write" pill.
 */
export interface TestimonyProspect {
  billId: string;
  billNumber: string;
  billTitle: string | null;
  nickname: string | null;
  description: string | null;
  billUrl: string;
  year: number | null;
  billStatus: string;
  committeeAssignment: string | null;
  /** Most recent scraped status update, for hearing-datetime parsing. */
  latestStatusText: string | null;
  /** A hearing is scheduled (and still ahead); false while the bill waits for one. */
  scheduled: boolean;
  /** Who in the org tracks it, on an org's list. */
  trackedBy?: BillTracker[];
}

/**
 * One row on the Testimonies page: the user's testimony plus enough bill
 * context to render state, deadlines, and links (already unwrapped for the
 * client).
 */
export interface TestimonyListItem extends TestimonyRoundFields {
  /** The testimony's id — a bill can have several, one per hearing round. */
  id: string;
  billId: string;
  billNumber: string;
  billTitle: string | null;
  nickname: string | null;
  billUrl: string;
  year: number | null;
  billStatus: string;
  committeeAssignment: string | null;
  dead: boolean;
  /** Null until the writer says where they stand. */
  position: TestimonyPosition | null;
  authorName: string;
  organization: string;
  /** Plain-text preview of the testimony body ('' when the draft is empty). */
  excerpt: string;
  updatedAt: string | null;
  /** Null while the testimony is still a draft. */
  submittedAt: string | null;
  /** Most recent scraped status update, for hearing-datetime parsing. */
  latestStatusText: string | null;
  /**
   * This testimony is for the bill's current hearing round, so the latest
   * hearing notice (countdown, urgency) applies to it. False for earlier rounds.
   */
  isCurrentRound: boolean;
  /** Label of the bill's current hearing round ("Senate · AGL"). */
  currentRoundLabel: string;
  /** The org member who wrote it (stable key — names aren't unique). */
  authorId: string;
  /** Display name of the org member who wrote it. */
  writtenBy: string;
  /** The caller wrote it. */
  mine: boolean;
  /** The caller may edit it (its author, or an admin of its org). */
  canEdit: boolean;
}

/** Payload for saving a draft. */
export interface TestimonyDraftInput {
  billId: string;
  /** The active org. Decides who sees a testimony being started; saving an existing one never moves it. */
  tenantId?: string | null;
  authorName: string;
  organization: string;
  position: TestimonyPosition | null;
  contentJson: unknown;
}

/** Payload for saving an existing testimony by id (the bill is fixed by the row). */
export type TestimonyUpdateInput = Omit<TestimonyDraftInput, 'billId'>;

/** Payload for starting a testimony for a bill's current hearing round. */
export interface TestimonyCreateInput {
  billId: string;
  /** The org to share it with when starting blank; a copy keeps its source's org. */
  tenantId?: string | null;
  /** Copy header + body from this testimony (the caller's own) instead of starting blank. */
  copyFromId?: string | null;
  /** Prefill for the author field when starting blank. */
  authorName?: string;
}

/** A followed bill offered in the "New testimony" picker on Your Testimonies. */
export interface TestimonyBillOption {
  billId: string;
  billNumber: string;
  billTitle: string | null;
  nickname: string | null;
  billStatus: string;
  /** Who hears it: the committee the hearing notice names, else the one holding the bill. */
  committee: string | null;
  /** Its latest status line, which carries the hearing's date and time. */
  latestStatusText: string | null;
  /** A hearing is scheduled and its submission window hasn't closed — testimony can be submitted now. */
  scheduled: boolean;
  /** The user already has a testimony covering the current round (picking it opens that one). */
  written: boolean;
  /** Why public testimony is closed right now (hearing held, conference, ...); null while open. */
  closedReason: string | null;
}
