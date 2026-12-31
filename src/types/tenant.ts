import type { Bill, BillSearchResult } from '@/types/legislation';

export type SystemRole = 'sysadmin' | 'user';
export type OrgRole = 'admin' | 'worker';

export interface Membership {
  tenantId: string;
  slug: string;
  name: string;
  orgRole: OrgRole;
}

export interface ActiveTenant {
  tenantId: string;
  slug: string;
  name: string;
  orgRole: OrgRole;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  createdAt: Date | string;
  brandingConfig: Record<string, unknown> | null;
}

/** The org shown on a public /community/<slug> board. */
export interface PublicBoardOrg {
  tenantId: string;
  name: string;
  slug: string;
  description: string;
}

/** Everything a public board page renders; identical for every viewer. */
export interface PublicBoard {
  org: PublicBoardOrg;
  bills: Bill[];
  testimonyBillIds: string[];
}

/** An admin's preview of their own org's board — shown even while private. */
export interface MyOrgBoard extends PublicBoard {
  publicBoard: boolean;
}

export interface OrgSampleBill {
  id: string;
  billNumber: string | null;
  billTitle: string | null;
}

export interface PublicOrg {
  tenantId: string;
  name: string;
  slug: string;
  description: string;
  isFollowing: boolean;
  followerCount: number;
  billCount: number;
  /** Up to 3 most-recently-updated bills this org tracks, for the Browse card preview. */
  sampleBills: OrgSampleBill[];
}

/**
 * The viewer's own org, for the "Your team" card. Like PublicOrg but
 * carries publicBoard (the card shows a public/private badge) and is returned
 * regardless of public visibility.
 */
export interface MyOrg extends PublicOrg {
  publicBoard: boolean;
}

/** An org invite waiting for the signed-in user (shown in the account menu). */
export interface PendingInvite {
  token: string;
  tenantId: string;
  orgName: string;
  invitedBy: string;
}

/** One organization on the Community list. */
export interface CommunityOrg {
  tenantId: string;
  name: string;
  slug: string;
  description: string;
  isFollowing: boolean;
  /** Every bill on its board, past sessions included. */
  billCount: number;
  /** The bills on its board that are in Community.bills. */
  billIds: string[];
  /** For each of billIds, the Hawaiʻi day (YYYY-MM-DD) it first went on the board; '' when not known. */
  addedOn: string[];
}

/** Everything the Community list shows, for whoever is looking. */
export interface Community {
  /** Organizations with a public board, by name. The viewer's own is `mine` instead. */
  orgs: CommunityOrg[];
  /**
   * The bills on those boards, each once, without past sessions. `is_tracked`
   * means "on the viewer's board", whoever in their organization put it there.
   */
  bills: BillSearchResult[];
  /** The viewer has a board to compare with: signed in, with a bill on it. */
  compares: boolean;
  /** The organization the viewer has open, public or not. */
  mine: {
    tenantId: string;
    name: string;
    slug: string;
    publicBoard: boolean;
    billCount: number;
    followerCount: number;
  } | null;
}
