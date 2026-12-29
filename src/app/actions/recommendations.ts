'use server';

import { requireSession } from '@/lib/auth/auth-guards';
import {
  getRecommendedBills,
  type RecommendationsResponse,
} from '@/db/queries/recommendations';

/**
 * Server-action arm for data.recommendations.get. Caller's own recommendations;
 * tenantId leaves out what that org tracks too; the query checks membership.
 */
export async function getRecommendationsAction(
  params: { tenantId?: string | null } = {},
): Promise<RecommendationsResponse> {
  const { user } = await requireSession.fromAction();
  return getRecommendedBills(user.id, { tenantId: params.tenantId ?? null });
}
