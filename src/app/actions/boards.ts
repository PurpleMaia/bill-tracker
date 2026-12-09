'use server';

import type { Bill } from '@/types/legislation';
import type { PublicOrg, MyOrg, PublicBoard, MyOrgBoard } from '@/types/tenant';
import { optionalSession, requireSession, requireAdmin, requireMembership } from '@/lib/auth/auth-guards';
import { ApiError } from '@/lib/core/errors';
import {
  listPublicTenants,
  listFollowedTenants,
  followOrg,
  unfollowOrg,
  getPublicTenant,
  getPublicTenantBySlug,
  getMyOrgStats,
  getTenantSettings,
  setPublicBoard,
  setTenantDescription,
} from '@/db/queries/tenants';
import { getOrgTestimonyBillIds } from '@/db/queries/testimony';
import { getAllTrackedBills, getUserTrackedBillIds } from '@/db/queries/bills-read';
import { applyViewerToBills } from '@/db/queries/viewer-bill-fields';
import { getOrgBoardContents, getOrgBoardInfo } from '@/db/queries/org-board';
import type {
  GetBoardParams,
  FollowParams,
  OrgTestimonyStatusParams,
  SetPublicBoardParams,
  SetOrgDescriptionParams,
  OrgSettingsParams,
  MyOrgStatsParams,
  PublicBoardParams,
  MyOrgBoardParams,
} from '@/lib/data-client/boards.params';

export async function listPublicOrgsAction(): Promise<PublicOrg[]> {
  // Open to signed-out visitors, matching the fetch arm: browsing public orgs
  // needs no account, only following does.
  const { user } = await optionalSession.fromAction();
  return listPublicTenants(user?.id ?? null);
}

export async function getMyOrgStatsAction(params: MyOrgStatsParams): Promise<MyOrg | null> {
  const { user } = await requireMembership.fromAction(params.tenantId);
  return getMyOrgStats(params.tenantId, user.id);
}

export async function listFollowedOrgsAction(): Promise<PublicOrg[]> {
  const { user } = await requireSession.fromAction();
  return listFollowedTenants(user.id);
}

export async function followOrgAction(params: FollowParams): Promise<void> {
  const { user } = await requireSession.fromAction();
  // Only allow following orgs that are actually public.
  const org = await getPublicTenant(params.tenantId);
  if (!org) throw new ApiError('TENANT_NOT_FOUND', 404, 'Organization not found');
  await followOrg(user.id, params.tenantId);
}

export async function unfollowOrgAction(params: FollowParams): Promise<void> {
  const { user } = await requireSession.fromAction();
  await unfollowOrg(user.id, params.tenantId);
}

export async function getBoardAction(params: GetBoardParams): Promise<Bill[]> {
  const { user } = await requireSession.fromAction();
  const org = await getPublicTenant(params.tenantId);
  if (!org) throw new ApiError('BOARD_NOT_FOUND', 404, 'Board not found');
  // includeTrackedBy: false — person-tracking data never leaves the DB here.
  const bills = await getAllTrackedBills(params.showArchived, params.tenantId, false);
  return applyViewerToBills(bills, user.id);
}

// A public board needs no account: public_board means anyone can view it. No
// session is resolved because nothing in the response depends on the viewer.
export async function getPublicBoardAction(params: PublicBoardParams): Promise<PublicBoard> {
  const org = await getPublicTenantBySlug(params.slug);
  if (!org) throw new ApiError('BOARD_NOT_FOUND', 404, 'Board not found');
  return {
    org: { tenantId: org.id, name: org.name, slug: org.slug, description: org.description },
    ...(await getOrgBoardContents(org.id)),
  };
}

// An admin's preview of their own org's board, as visitors see it. Works while
// the board is private, so admins can check it before making it public.
export async function getMyOrgBoardAction(params: MyOrgBoardParams): Promise<MyOrgBoard> {
  await requireAdmin.fromAction(params.tenantId);
  const org = await getOrgBoardInfo(params.tenantId);
  if (!org) throw new ApiError('TENANT_NOT_FOUND', 404, 'Organization not found');
  return {
    org: { tenantId: org.id, name: org.name, slug: org.slug, description: org.description },
    publicBoard: org.public_board,
    ...(await getOrgBoardContents(org.id)),
  };
}

export async function getMyTrackedBillIdsAction(): Promise<string[]> {
  const { user } = await requireSession.fromAction();
  return getUserTrackedBillIds(user.id);
}

export async function getOrgTestimonyStatusAction(
  params: OrgTestimonyStatusParams,
): Promise<string[]> {
  await requireSession.fromAction();
  const org = await getPublicTenant(params.tenantId);
  if (!org) throw new ApiError('BOARD_NOT_FOUND', 404, 'Board not found');
  return getOrgTestimonyBillIds(params.tenantId, params.billIds);
}

export async function getOrgSettingsAction(
  params: OrgSettingsParams,
): Promise<{ publicBoard: boolean; description: string }> {
  await requireAdmin.fromAction(params.tenantId);
  return getTenantSettings(params.tenantId);
}

export async function setPublicBoardAction(params: SetPublicBoardParams): Promise<void> {
  await requireAdmin.fromAction(params.tenantId);
  await setPublicBoard(params.tenantId, params.enabled);
}

export async function setOrgDescriptionAction(params: SetOrgDescriptionParams): Promise<void> {
  await requireAdmin.fromAction(params.tenantId);
  await setTenantDescription(params.tenantId, params.description);
}
