'use client';

import { useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { DialogOverlay } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/contexts/auth-context';
import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import type { SummaryResult } from '@/types/legislation';

const SAVED =
  'Our self-hosted AI model will write this summary. To keep AI use low, we save it and share it with the community. Everyone who opens this page will see the same summary, and no one needs to run the AI again.';

const COPY = {
  // Summaries of changes are not stored, so this one must not say they are.
  changes: {
    button: 'Summarize changes',
    title: 'Summarize these changes?',
    text: 'Our self-hosted AI model will write this summary. Only you will see it, and it is not saved, so please ask only when it helps.',
    source: 'draft',
  },
  report: { button: 'Summarize report', title: 'Summarize this report?', text: SAVED, source: 'report' },
  bill: { button: 'Summarize bill', title: 'Summarize this bill?', text: SAVED, source: 'bill' },
} as const;

/**
 * The AI summary of a document, or the button that asks for one, beside the way
 * to the related document (`children`). With AI turned off there is no summary
 * and no mention of one. The server checks the opt-in again before any inference.
 */
export function Summary({
  kind,
  id,
  saved,
  write,
  children,
}: {
  kind: keyof typeof COPY;
  /** Identifies what is summarized; the answer is kept under it for this visit. */
  id: string;
  /** The stored summary, when someone already asked. */
  saved?: string | null;
  /** Null when there is nothing to summarize. */
  write: (() => Promise<SummaryResult>) | null;
  children?: React.ReactNode;
}) {
  const { preferences } = useAuth();
  const aiOn = preferences?.ai_opt_in === true;
  const [asking, setAsking] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const copy = COPY[kind];

  const written = useQuery({
    queryKey: ['bill-summary', kind, id],
    queryFn: () => write!(),
    enabled: false,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const text = aiOn ? (written.data?.summary ?? saved ?? null) : null;
  const canAsk = aiOn && !text && !!write;
  if (!text && !canAsk && !children) return null;

  return (
    <div className="mt-4" aria-busy={written.isFetching || undefined}>
      {written.isFetching ? (
        <Bones className="mb-4 max-w-[62ch]">
          <Bone className="my-[7px] h-3 w-full" />
          <Bone className="mb-[7px] mt-[14px] h-3 w-2/3" />
        </Bones>
      ) : text ? (
        <div className={cn('mb-4', APPEAR)}>
          <p className="max-w-[62ch] whitespace-pre-line text-[17px] leading-[26px]">{text}</p>
          <p className="mt-1 text-[13px] leading-[18px] text-ink-muted">
            Written by AI. Check the {copy.source} itself before you testify.
          </p>
        </div>
      ) : canAsk && written.isError ? (
        <p role="alert" className="mb-4 max-w-[62ch] text-[15px] leading-[23px]">
          {written.error.message || 'We could not write a summary. Try again.'}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3 empty:hidden">
        {children}
        {canAsk && (
          <Button
            variant="outline"
            size="xs"
            aria-haspopup="dialog"
            disabled={written.isFetching}
            onClick={() => setAsking(true)}
            className="border-alaea px-3 text-sm text-alaea hover:bg-alaea-100 hover:text-alaea-700"
          >
            <Sparkles aria-hidden="true" />
            {copy.button}
          </Button>
        )}
      </div>

      <DialogPrimitive.Root open={asking} onOpenChange={setAsking}>
        <DialogPrimitive.Portal>
          <DialogOverlay className="bg-ink/50 !duration-200 motion-reduce:!animate-none" />
          <DialogPrimitive.Content
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              cancel.current?.focus();
            }}
            className="fixed inset-0 z-overlay m-auto h-fit w-[min(440px,calc(100vw-32px))] rounded-lg bg-paper-raised p-6 text-ink shadow-lift data-[state=open]:animate-appear data-[state=closed]:animate-vanish motion-reduce:!animate-none"
          >
            <DialogPrimitive.Title className="font-display text-xl font-extrabold leading-[26px] tracking-[-0.01em]">
              {copy.title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-[15px] leading-[23px]">{copy.text}</DialogPrimitive.Description>
            <div className="mt-6 flex justify-end gap-3">
              <DialogPrimitive.Close asChild>
                <Button ref={cancel} variant="outline">Cancel</Button>
              </DialogPrimitive.Close>
              <Button
                variant="act"
                onClick={() => {
                  setAsking(false);
                  void written.refetch();
                }}
              >
                <Sparkles aria-hidden="true" />
                Summarize
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
