'use client';

import { useAuth } from '@/hooks/contexts/auth-context';
import { canGenerateAiSummaries, canViewAiSummaries, type AiPreference } from '@/lib/ai/ai-preference';

/**
 * The viewer's AI setting for UI decisions. Signed-out visitors have no
 * preference and are treated as view-only. This is a display courtesy: the
 * server already leaves AI text out for viewers on "Off" and re-checks
 * "Generate & view" before any inference.
 */
export function useAiPreference(): {
  signedIn: boolean;
  pref: AiPreference | null;
  canView: boolean;
  canGenerate: boolean;
} {
  const { user, preferences } = useAuth();
  const pref = user ? preferences?.ai_preference ?? null : null;
  return {
    signedIn: !!user,
    pref,
    canView: canViewAiSummaries(pref),
    canGenerate: canGenerateAiSummaries(pref),
  };
}
