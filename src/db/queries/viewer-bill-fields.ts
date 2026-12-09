// The per-viewer fields on bills, applied by every transport arm that returns
// bills (lists, search, recommendations, details, version compare):
//
//  - nickname: the viewer's own nickname (user_bill_preferences) when they set
//    one, else the bill's shared nickname.
//  - AI text: left out of the payload entirely for a viewer whose AI setting is
//    "Off" — not just hidden in the UI. "Generate & view" and "View only"
//    viewers (and signed-out visitors) get the shared summaries.
//
// NOT 'use server': these take a caller-supplied viewerId and must be reached
// only through a guarded action/route that resolved that id from the session.

import { getViewerAiPreference } from '@/db/queries/user-preferences';
import { getCachedDiffSummary } from '@/db/queries/summaries';
import { getUserBillNicknames, userTracksBill } from '@/db/queries/bill-nicknames';
import { canViewAiSummaries, withoutAiHeadlines, withoutAiText } from '@/lib/ai/ai-preference';
import type { BillDetails } from '@/types/legislation';

type ViewerBill = { id: string; nickname: string | null; ai_headline?: string | null };

export async function applyViewerToBills<T extends ViewerBill>(
  items: T[],
  viewerId: string | null | undefined,
): Promise<T[]> {
  if (items.length === 0) return items;
  const [pref, nicknames] = await Promise.all([
    getViewerAiPreference(viewerId),
    viewerId ? getUserBillNicknames(viewerId, items.map((b) => b.id)) : Promise.resolve(new Map<string, string>()),
  ]);
  const gated = canViewAiSummaries(pref) ? items : withoutAiHeadlines(items);
  if (nicknames.size === 0) return gated;
  return gated.map((b) => (nicknames.has(b.id) ? { ...b, nickname: nicknames.get(b.id)! } : b));
}

export async function applyViewerToBillDetails(
  details: BillDetails,
  viewerId: string | null | undefined,
): Promise<BillDetails> {
  const [pref, nicknames, tracks] = await Promise.all([
    getViewerAiPreference(viewerId),
    viewerId ? getUserBillNicknames(viewerId, [details.id]) : Promise.resolve(new Map<string, string>()),
    viewerId ? userTracksBill(viewerId, details.id) : Promise.resolve(false),
  ]);
  const gated = canViewAiSummaries(pref) ? details : withoutAiText(details);
  return {
    ...gated,
    nickname: nicknames.get(details.id) ?? gated.nickname,
    viewer_tracks: tracks,
  };
}

/**
 * The shared summary of olderId → newerId, if one was generated and this
 * viewer may see AI text. Callers must have scoped both ids to billId.
 */
export async function getVisibleDiffSummary(
  viewerId: string | null | undefined,
  billId: string,
  olderId: string,
  newerId: string,
): Promise<string | null> {
  if (!canViewAiSummaries(await getViewerAiPreference(viewerId))) return null;
  return getCachedDiffSummary(billId, olderId, newerId);
}
