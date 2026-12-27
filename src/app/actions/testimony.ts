'use server';

import { requireSession, requireMembership } from '@/lib/auth/auth-guards';
import {
  createTestimonyForCurrentRound,
  deleteTestimony,
  deleteTestimonyById,
  getTestimonyById,
  getTestimonyDraft,
  getTestimonyStatuses,
  getTeamTestimonyStatuses,
  listTestimonyProspects,
  listBillTestimonies,
  listTestimonyBillOptions,
  listTeamTestimonies,
  listUserTestimonies,
  markTestimonySubmitted,
  markTestimonySubmittedById,
  shareTestimony,
  updateTestimony,
  upsertTestimonyDraft,
} from '@/db/queries/testimony';
import type {
  TestimonyBillOption,
  TestimonyCreateInput,
  TestimonyDraft,
  TestimonyDraftInput,
  TestimonyListItem,
  TestimonyProspect,
  TestimonyStatus,
  TestimonyUpdateInput,
  TeamTestimonyStatus,
} from '@/types/testimony';
import type { TestimonyOrgContext } from '@/lib/testimony/testimony-access';

/** The caller, plus their org context when acting in one (membership checked). */
async function callerIn(tenantId: string | null | undefined): Promise<{ userId: string; org?: TestimonyOrgContext }> {
  if (!tenantId) {
    const { user } = await requireSession.fromAction();
    return { userId: user.id };
  }
  const { user, orgRole } = await requireMembership.fromAction(tenantId);
  return { userId: user.id, org: { tenantId, orgRole } };
}

/** Server-action arm for data.testimony.getDraft. Returns the caller's own draft. */
export async function getTestimonyDraftAction(billId: string): Promise<TestimonyDraft | null> {
  const { user } = await requireSession.fromAction();
  return getTestimonyDraft(user.id, billId);
}

/** Server-action arm for data.testimony.saveDraft. Upserts the caller's own draft. */
export async function saveTestimonyDraftAction(
  input: TestimonyDraftInput,
): Promise<TestimonyDraft> {
  const { user } = input.tenantId
    ? await requireMembership.fromAction(input.tenantId)
    : await requireSession.fromAction();
  return upsertTestimonyDraft(user.id, input);
}

/** Server-action arm for data.testimony.markSubmitted. Flags the caller's own testimony. */
export async function markTestimonySubmittedAction(billId: string): Promise<TestimonyDraft> {
  const { user } = await requireSession.fromAction();
  return markTestimonySubmitted(user.id, billId);
}

/** Server-action arm for data.testimony.remove. Deletes the caller's own testimony. */
export async function deleteTestimonyAction(billId: string): Promise<void> {
  const { user } = await requireSession.fromAction();
  return deleteTestimony(user.id, billId);
}

/** Server-action arm for data.testimony.list. The caller's testimonies with bill context. */
export async function listUserTestimoniesAction(): Promise<TestimonyListItem[]> {
  const { user } = await requireSession.fromAction();
  return listUserTestimonies(user.id);
}

/** Server-action arm for data.testimony.prospects. Tracked bills needing testimony. */
export async function listTestimonyProspectsAction(): Promise<TestimonyProspect[]> {
  const { user } = await requireSession.fromAction();
  return listTestimonyProspects(user.id);
}

/** Server-action arm for data.testimony.getStatuses. The caller's per-bill progress. */
export async function getTestimonyStatusesAction(): Promise<TestimonyStatus[]> {
  const { user } = await requireSession.fromAction();
  return getTestimonyStatuses(user.id);
}

/**
 * Server-action arm for data.testimony.getById. The caller's own testimony,
 * or with tenantId one a teammate wrote for that org; else null.
 */
export async function getTestimonyByIdAction(
  testimonyId: string,
  tenantId?: string | null,
): Promise<TestimonyDraft | null> {
  const { userId, org } = await callerIn(tenantId);
  return getTestimonyById(userId, testimonyId, org);
}

/** Server-action arm for data.testimony.listForBill. The caller's testimonies for one bill. */
export async function listBillTestimoniesAction(billId: string): Promise<TestimonyDraft[]> {
  const { user } = await requireSession.fromAction();
  return listBillTestimonies(user.id, billId);
}

/** Server-action arm for data.testimony.create. Starts the caller's testimony for the bill's current round. */
export async function createTestimonyAction(input: TestimonyCreateInput): Promise<TestimonyDraft> {
  const { user } = input.tenantId
    ? await requireMembership.fromAction(input.tenantId)
    : await requireSession.fromAction();
  return createTestimonyForCurrentRound(user.id, input);
}

/**
 * Server-action arm for data.testimony.update. Saves one of the caller's own
 * testimonies, or (org admins) a teammate's testimony for input.tenantId.
 */
export async function updateTestimonyAction(
  testimonyId: string,
  input: TestimonyUpdateInput,
): Promise<TestimonyDraft> {
  const { userId, org } = await callerIn(input.tenantId);
  return updateTestimony(userId, testimonyId, input, org);
}

/**
 * Server-action arm for data.testimony.markSubmittedById. Flags one of the
 * caller's own testimonies, or (org admins) a teammate's for tenantId, as
 * submitted; `submitted: false` moves it back to drafts.
 */
export async function markTestimonySubmittedByIdAction(
  testimonyId: string,
  tenantId?: string | null,
  submitted = true,
): Promise<TestimonyDraft> {
  const { userId, org } = await callerIn(tenantId);
  return markTestimonySubmittedById(userId, testimonyId, org, submitted !== false);
}

/** Server-action arm for data.testimony.share. Shares the caller's own private testimony with an org. */
export async function shareTestimonyAction(testimonyId: string, tenantId: string): Promise<TestimonyDraft> {
  const { user } = await requireMembership.fromAction(tenantId);
  return shareTestimony(user.id, testimonyId, tenantId);
}

/** Server-action arm for data.testimony.listTeam. Teammates' testimonies for the org. */
export async function listTeamTestimoniesAction(tenantId: string): Promise<TestimonyListItem[]> {
  const { user, orgRole } = await requireMembership.fromAction(tenantId);
  return listTeamTestimonies(user.id, { tenantId, orgRole });
}

/** Server-action arm for data.testimony.teamStatuses. Per-bill teammate testimony for board badges. */
export async function getTeamTestimonyStatusesAction(tenantId: string): Promise<TeamTestimonyStatus[]> {
  const { user } = await requireMembership.fromAction(tenantId);
  return getTeamTestimonyStatuses(user.id, tenantId);
}

/** Server-action arm for data.testimony.removeById. Deletes one of the caller's own testimonies. */
export async function deleteTestimonyByIdAction(testimonyId: string): Promise<void> {
  const { user } = await requireSession.fromAction();
  return deleteTestimonyById(user.id, testimonyId);
}

/** Server-action arm for data.testimony.billOptions. The caller's followed bills for the New testimony picker. */
export async function listTestimonyBillOptionsAction(): Promise<TestimonyBillOption[]> {
  const { user } = await requireSession.fromAction();
  return listTestimonyBillOptions(user.id);
}
