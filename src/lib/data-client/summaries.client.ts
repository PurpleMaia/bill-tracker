import { defineClient } from './define-client';
import { summarizeDocumentAction, summarizeDiffAction } from '@/app/actions/summaries';
import type { SummaryResult } from '@/types/legislation';
import { describeSummaryHttpFailure } from '@/lib/ai/ai-errors';
import type { SummaryTarget } from '@/db/queries/summaries';

// ---- fetch arm ----

/** fetch() itself rejects only when no response arrived at all. */
async function post(url: string, body: unknown): Promise<Response> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('The server could not be reached. Check your connection and try again.');
  }
}

async function summarizeDocumentFetch(input: {
  target: SummaryTarget;
  billId: string;
  id: string;
  refresh?: boolean;
}): Promise<SummaryResult> {
  // The [id] segment carries the BILL id, which the server uses to scope the
  // document lookup — the document's own id goes in the body.
  const res = await post(`/api/bills/${input.billId}/summarize`, {
    target: input.target,
    id: input.id,
    refresh: input.refresh === true,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(describeSummaryHttpFailure(res.status, err.error, "Couldn't summarize this document. Try again."));
  }
  return res.json();
}

async function summarizeDiffFetch(input: {
  billId: string;
  olderId: string;
  newerId: string;
}): Promise<SummaryResult> {
  const res = await post(`/api/bills/${input.billId}/summarize-diff`, {
    olderId: input.olderId,
    newerId: input.newerId,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(describeSummaryHttpFailure(res.status, err.error, "Couldn't summarize these changes. Try again."));
  }
  return res.json();
}

export const summariesClient = defineClient('summaries', {
  summarizeDocument: { action: summarizeDocumentAction, fetch: summarizeDocumentFetch },
  summarizeDiff: { action: summarizeDiffAction, fetch: summarizeDiffFetch },
});
