import { db } from '@/db/kysely/client';
import { applyPreferenceDefaults } from '@/lib/core/preferences';
import { normalizeInterests } from '@/lib/bills/recommendation-topics';
import type { PreferencesPatch, UserPreferences } from '@/types/preferences';
import { DEFAULT_AI_PREFERENCE, isAiPreference, type AiPreference } from '@/lib/ai/ai-preference';

/**
 * Returns the user's preferences, applying defaults when no row exists.
 * Always returns a fully-populated object.
 */
export async function getUserPreferences(userId: string): Promise<UserPreferences> {
  const row = await db
    .selectFrom('user_preferences')
    .select([
      'ai_preference',
      'kanban_detailed_view',
      'interest_topics',
      'interest_keywords',
      'onboarded_at',
    ])
    .where('user_id', '=', userId)
    .executeTakeFirst();

  if (!row) return applyPreferenceDefaults(null);
  return applyPreferenceDefaults({
    ...row,
    // The column is CHECK-constrained, but a value this build doesn't know must
    // still resolve to a valid position rather than leak through untyped.
    ai_preference: isAiPreference(row.ai_preference) ? row.ai_preference : DEFAULT_AI_PREFERENCE,
    onboarded_at: row.onboarded_at ? new Date(row.onboarded_at).toISOString() : null,
  });
}

/**
 * Upserts the user's preferences with the given patch and returns the full,
 * defaults-applied preferences. Only known fields are written; interests are
 * normalized and `mark_onboarded` stamps the server clock.
 */
export async function updateUserPreferences(
  userId: string,
  patch: PreferencesPatch,
): Promise<UserPreferences> {
  // Whitelist the writable fields so callers can't inject arbitrary columns.
  const writable: {
    ai_preference?: AiPreference;
    kanban_detailed_view?: boolean;
    interest_topics?: string[];
    interest_keywords?: string[];
    onboarded_at?: Date;
  } = {};
  // Only one of the three positions is accepted; anything else is ignored.
  if (isAiPreference(patch.ai_preference)) writable.ai_preference = patch.ai_preference;
  if (typeof patch.kanban_detailed_view === 'boolean') {
    writable.kanban_detailed_view = patch.kanban_detailed_view;
  }
  // Only a real array counts: a null/other value in a raw PATCH body must not
  // be normalized to [] and wipe the stored interests.
  const hasTopics = Array.isArray(patch.interest_topics);
  const hasKeywords = Array.isArray(patch.interest_keywords);
  if (hasTopics || hasKeywords) {
    const normalized = normalizeInterests({
      topics: patch.interest_topics,
      keywords: patch.interest_keywords,
    });
    if (hasTopics) writable.interest_topics = normalized.topics;
    if (hasKeywords) writable.interest_keywords = normalized.keywords;
  }
  if (patch.mark_onboarded === true) writable.onboarded_at = new Date();

  await db
    .insertInto('user_preferences')
    .values({
      user_id: userId,
      ...writable,
      updated_at: new Date(),
    })
    .onConflict((oc) =>
      oc.column('user_id').doUpdateSet({
        ...writable,
        updated_at: new Date(),
      }),
    )
    .execute();

  return getUserPreferences(userId);
}

/**
 * The AI setting of whoever is viewing, for gating AI text on read paths.
 * Null for a signed-out viewer, who is treated as view-only
 * (see canViewAiSummaries).
 */
export async function getViewerAiPreference(userId: string | null | undefined): Promise<AiPreference | null> {
  if (!userId) return null;
  return (await getUserPreferences(userId)).ai_preference;
}
