import type { KANBAN_COLUMNS } from '@/lib/bills/kanban-columns';
import type { SearchFilters } from '@/lib/bills/search-params';
import { Timestamp } from '../db/types';

// Extract column IDs as possible statuses
export type BillStatus = (typeof KANBAN_COLUMNS)[number]['id'];

/**
 * Represents an introducer of a bill.
 */
export interface Introducer {
  name: string;
  /** URL to the introducer's picture. */
  imageUrl?: string;
}

/**
 * A specific draft version of a bill (e.g. HB139, HB139_HD1, HB139_SD1).
 * Backed by the bill_versions table.
 */
export interface BillVersion {
  id: string;
  label: string;
  htmlLink: string | null;
  pdfLink: string | null;
  originalText: string | null;
  aiSummary: string | null;
  createdAt: string | null;
  /** When the stored AI summary was generated; null if never summarized. */
  summaryGeneratedAt: string | null;
}

/**
 * A committee report on a bill (e.g. HSCR65, SSCR1197).
 * Backed by the committee_reports table. The label embeds the version it
 * belongs to, e.g. "HB139_HD1_HSCR65" belongs to the "HB139_HD1" version.
 */
export interface CommitteeReport {
  id: string;
  label: string;
  reportCode: string | null;
  htmlLink: string | null;
  pdfLink: string | null;
  originalText: string | null;
  aiSummary: string | null;
  createdAt: string | null;
  /** When the stored AI summary was generated; null if never summarized. */
  summaryGeneratedAt: string | null;
}

/**
 * Represents a news article related to the bill.
 */
export interface NewsArticle {
  title: string;
  url: string;
  source: string; // e.g., "Honolulu Star-Advertiser"
  date: Date;
}


/**
 * Represents a bill in the legislative process.
 */
export interface Bill {
  // attributes from the database
  id: string;
  bill_number: string;
  bill_title: string;
  nickname: string | null;
  bill_url: string;
  year: number | null;
  current_bill_status: string;
  current_status_string: string;
  description: string;
  archived: boolean;
  dead: boolean;
  committee_assignment: string | null;
  /** Stored current committee step (upper-cased codes; joint = two); null when none. */
  current_committee?: string[] | null;
  /**
   * The committee step the bill waits on, resolved server-side from the full
   * status history (current_committee when stored, else inferred) — so list
   * views, which carry no history, agree with the bill's detail pages.
   */
  committee_step?: string[] | null;
  introducer?: string;
  /** Drafts on file, newest last ("HD1 SD2"); absent when no versions were loaded. */
  drafts?: string;

  // client side attributes
  latest_update: StatusUpdate | null;
  /** How many status updates the bill has had, for the "New" mark. */
  update_count?: number;
  /** Any status line is the Governor's final veto (latest_update alone can miss it). */
  final_veto?: boolean;
  previous_status?: BillStatus;

  // LLM state 
  llm_suggested?: boolean;
  llm_processing?: boolean;
  tags?: Tag[];
  tracked_count?: number;
  tracked_by?: BillTracker[];
  /** The bill's companion (same measure, other chamber), if any; live one preferred. */
  companion?: BillCompanion | null;
}

/** A bill's companion, as shown on its card. */
export interface BillCompanion {
  id: string;
  bill_number: string;
  year: number | null;
  /** The org's own status for the companion when the org tracks it, else its public bill_status. */
  status: string;
  /** The companion became law (public status governorSigns / lawWithoutSignature). */
  enacted: boolean;
  /** The companion itself failed. */
  dead: boolean;
}

export interface BillDetails extends Bill {
  committee_assignment: string;
  introducer: string;
  food_related: boolean | null;
  created_at: Date | null;
  updated_at: Date | null;

  updates: StatusUpdate[];
  versions: BillVersion[];
  reports: CommitteeReport[];
}

export interface BillTracker {
  id: string;
  email: string | null;
  username: string | null;
  adopted_at?: Date | string | null;
}

export interface TempBill {
  id: string;
  /** The saved request; none for a suggestion that lives only in the browser. */
  proposalId?: string;
  bill_id?: string;
  bill_number?: string | null;
  bill_title: string | null;
  current_status: BillStatus;
  proposed_status: BillStatus;
  target_idx: number;
  source?: 'llm' | 'human';
  approval_status?: 'pending' | 'approved' | 'rejected';
  proposed_by?: {
    user_id: string;
    role: 'intern' | 'supervisor' | 'admin' | 'worker';
    at: string;      // ISO timestamp
    note?: string;
    username?: string;
    email?: string;
  };
};

export interface StatusUpdate {
  chamber: string;
  date: string;
  id: string;
  statustext: string
}

/**
 * Represents a tag that can be applied to bills.
 */
export interface Tag {
  id: string;
  name: string;
  color?: string | null;
  tenant_id: string;
  created_at?: Date | string;
  updated_at?: Date | string;
}

/**
 * Params for a version-to-version diff request. Declared here rather than in
 * actions/bills.ts because a 'use server' file may only export async functions.
 */
export interface CompareVersionsParams {
  billId: string;
  olderId: string;
  newerId: string;
}

/** A generated AI summary plus the model that produced it. */
export interface SummaryResult {
  summary: string;
  model: string;
}

/**
 * Lean projection for the /search page. Deliberately excludes tags, status
 * updates, and versions: getAdditionalBillData() issues extra queries per bill
 * set and search cards display none of it.
 */
export interface BillSearchResult {
  id: string;
  bill_number: string;
  bill_title: string;
  description: string;
  year: number | null;
  bill_status: string | null;
  dead: boolean;
  bill_url: string;
  updated_at: string | null;
  /** Board-style headline source — formatBillHeadline prefers this over the title. */
  /** Drafts on file, newest last ("HD1 SD2"). */
  drafts?: string;
  nickname: string | null;
  /** Committee referral codes, for the card's committee chip. */
  committee_assignment: string | null;
  /** Most recent status update, fetched batched (one DISTINCT ON query per page). */
  latest_update: StatusUpdate | null;
  /**
   * Whether the requesting user already tracks this bill. Always false when no
   * user is resolved (logged-out search), since tracking is user-scoped.
   */
  is_tracked: boolean;
  /** The bill's companion, if any (live one preferred), named on the card. */
  companion?: BillCompanion | null;
}

/** A Discover "Recommended for you" row item: a bill matched to the user's interests. */
export interface RecommendedBill extends BillSearchResult {
  /** InterestTerm labels, deduped, catalog order then keywords. */
  matched: string[];
  /** ISO datetime of the next hearing, only if in the future at rank time. */
  next_hearing_at: string | null;
}

export interface BillSearchResponse {
  items: BillSearchResult[];
  nextCursor: string | null;
  totalCount: number;
}

/**
 * Params for searchBills(). Declared here rather than in db/queries/bills-read.ts
 * because that file is 'use server' and may only export async functions.
 */
export interface SearchBillsParams extends SearchFilters {
  cursor?: string | null;
  limit?: number;
  /**
   * The requesting user, resolved server-side (never sent from the client).
   * Drives the per-row is_tracked flag and the tracked/untracked filter. When
   * absent, is_tracked is always false and the tracked filter is a no-op.
   */
  userId?: string | null;
  tenantId?: string | null;
}

/** An active committee leadership role held by a legislator. */
export interface LegislatorCommitteeRole {
  code: string;
  role: 'chair' | 'vice-chair';
}

/** One entry in the Discover legislator picker. */
export interface LegislatorOption {
  id: string;
  firstName: string;
  lastName: string;
  chamber: 'House' | 'Senate';
  district: number | null;
  inOffice: boolean;
  /** Active roles only; empty for non-chairs. Chair before vice-chair, then by code. */
  committees: LegislatorCommitteeRole[];
}
