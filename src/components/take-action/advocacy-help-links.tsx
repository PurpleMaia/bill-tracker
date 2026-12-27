import { Leaf } from 'lucide-react';
import { NewTabHint } from '@/components/ui/new-tab-hint';

export const SESSION_TOOLKIT_URL = 'https://www.foodpluspolicy.com/session-toolkit';
export const PUBLIC_TEMPLATES_URL =
  'https://docs.google.com/document/d/1k9qqZEhv3KXaVt67jU-8N_XBo6z7hr1OcPDEns8mLsk/edit?pli=1&tab=t.m65nvncdp2ve#heading=h.u0ak7vee3fon';

const LINK =
  'rounded-sm font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/**
 * Pointer to Hawaiʻi Food+ Policy's Session Toolkit and public templates.
 * Spotlit by the writer's and contact pages' tours (data-flow-tour="resources").
 * `plain` is one quiet line of text, without the box.
 */
export function AdvocacyHelpLinks({ plain = false }: { plain?: boolean }) {
  const toolkit = (
    <a href={SESSION_TOOLKIT_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
      {plain ? 'toolkit' : 'Session Toolkit'}
      <NewTabHint />
    </a>
  );
  const templates = (
    <a href={PUBLIC_TEMPLATES_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
      {plain ? 'templates' : 'public templates'}
      <NewTabHint />
    </a>
  );
  if (plain) {
    return (
      <p className="text-sm" data-flow-tour="resources">
        Not sure what to write? Try the {toolkit} or {templates}.
      </p>
    );
  }
  return (
    <div className="flex items-start gap-3 rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground sm:text-base" data-flow-tour="resources">
      <Leaf className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
      <p>
        Not sure what to write? See Hawai&#699;i Food+ Policy&rsquo;s {toolkit}, or view our {templates}.
      </p>
    </div>
  );
}
