'use client';

import { ArrowRight } from 'lucide-react';
import { LoginLink } from '@/components/auth/login-link';
import { requestOpenSettings } from '@/lib/core/settings-events';
import { useAiPreference } from '@/hooks/use-ai-preference';
import { cn } from '@/lib/core/utils';

const LINK = 'inline-flex items-center gap-0.5 font-medium text-primary hover:underline';

/**
 * Where to go to change AI summaries, phrased for the viewer's setting. Shown
 * under "What this bill does" and in the summary panels whenever the viewer
 * can't generate a summary themselves. Renders nothing for "Generate & view"
 * users, who get a Summarize button instead.
 *
 * `hasSummary` — whether an AI summary is on screen right now.
 */
export function AiSummaryCta({ hasSummary, className }: { hasSummary: boolean; className?: string }) {
  const { signedIn, pref, canGenerate } = useAiPreference();
  if (canGenerate) return null;

  const openAiSettings = () => requestOpenSettings({ tab: 'preferences', focus: 'ai' });

  let lead: string;
  let action: React.ReactNode;
  if (!signedIn) {
    lead = hasSummary ? 'Want summaries for other bills?' : 'Want a plain-language version?';
    action = <LoginLink className={LINK}>Sign in to generate AI summaries</LoginLink>;
  } else if (pref === 'off') {
    lead = 'AI summaries are off.';
    action = (
      <button type="button" onClick={openAiSettings} className={LINK}>
        Change in Settings <ArrowRight className="h-3 w-3" aria-hidden="true" />
      </button>
    );
  } else {
    lead = hasSummary ? 'Want to create summaries yourself?' : 'Want a plain-language version?';
    action = (
      <button type="button" onClick={openAiSettings} className={LINK}>
        Turn on AI summaries <ArrowRight className="h-3 w-3" aria-hidden="true" />
      </button>
    );
  }

  return (
    <p className={cn('flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground', className)}>
      <span>{lead}</span>
      {action}
    </p>
  );
}
