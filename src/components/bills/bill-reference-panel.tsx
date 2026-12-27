'use client';

import type { BillDetails } from '@/types/legislation';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { Term } from '@/components/ui/term';
import { resolveCommitteeTerm } from '@/lib/glossary/resolvers';
import { parseCommitteeCodes } from '@/lib/testimony/committees';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';

const CHAMBERS: Record<string, string> = { H: 'House', S: 'Senate' };

interface BillReferencePanelProps {
  bill: BillDetails;
}

/**
 * Read-only bill reference sidebar: description, introducers,
 * committees, capitol link, and status updates. The page's header already names the bill. Used by any full-page bill flow
 * (testimony writer, contact legislator) as the left context panel.
 */
export function BillReferencePanel({ bill }: BillReferencePanelProps) {
  const committeeNames = useCommitteeNames();
  return (
    <ScrollArea className="h-full">
      <div className="space-y-5 p-4">
        <div>
          <h3 className="mb-1 text-sm font-bold">Description</h3>
          <p className="text-sm leading-relaxed">{bill.description}</p>
        </div>

        <div>
          <h3 className="mb-1 text-sm font-bold">Introducers</h3>
          <p className="text-sm">{bill.introducer || 'Not listed'}</p>
        </div>

        <div>
          <h3 className="mb-1 text-sm font-bold">Committees</h3>
          <p className="text-sm">
            {bill.committee_assignment
              ? parseCommitteeCodes(bill.committee_assignment).map((code, i) => (
                  <span key={code}>
                    {i > 0 && ', '}
                    <Term variant="chip" billId={bill.id} term={resolveCommitteeTerm(code, committeeNames)}>
                      {code}
                    </Term>
                  </span>
                ))
              : 'None yet'}
          </p>
        </div>

        {bill.bill_url && (
          <a
            href={toPublicCapitolUrl(bill.bill_url)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:text-primary/80 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            See it on the Capitol site
            <NewTabHint />
          </a>
        )}

        <div>
          <h3 className="mb-1 text-sm font-bold">Status updates</h3>
          {bill.updates && bill.updates.length > 0 ? (
            <ol className="divide-y">
              {bill.updates.map((update, index) => (
                <li key={`${update.id || index}`} className="py-2.5 first:pt-1">
                  <p className="text-[13px] text-muted-foreground">
                    <span className={cn(index === 0 && 'font-semibold text-foreground')}>
                      {new Date(update.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                    {CHAMBERS[update.chamber] && ` · ${CHAMBERS[update.chamber]}`}
                  </p>
                  <p className="break-words text-sm leading-relaxed">{update.statustext}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">None yet.</p>
          )}
        </div>
      </div>
    </ScrollArea>
  );
}
