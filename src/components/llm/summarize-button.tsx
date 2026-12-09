'use client';

import { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/core/utils';
import { stageIndexAt, type SummaryStage } from '@/lib/ai/summary-stages';

interface SummarizeButtonProps {
  label: string;
  loading: boolean;
  /** Progress labels shown while loading (see summaryStages). */
  stages: SummaryStage[];
  onClick: () => void;
  className?: string;
}

/**
 * The one "create an AI summary" button. A real button (outlined, with a
 * hit area) but muted, so it sits quietly under the text it summarizes.
 * While loading, it steps through `stages` and dots show which one is up.
 */
export function SummarizeButton({ label, loading, stages, onClick, className }: SummarizeButtonProps) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!loading) {
      setStartedAt(null);
      return;
    }
    const start = Date.now();
    setStartedAt(start);
    setNow(start);
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [loading]);

  const stageIndex = loading && startedAt !== null ? stageIndexAt(stages, now - startedAt) : 0;
  const stage = stages[stageIndex];

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={loading}
      aria-busy={loading}
      className={cn(
        'h-auto min-h-8 gap-1.5 self-start whitespace-normal border-border/70 bg-muted/40 px-2.5 py-1.5 text-left text-xs font-medium text-muted-foreground shadow-none',
        'hover:bg-muted hover:text-foreground disabled:opacity-100',
        '[&_svg]:size-3.5',
        className,
      )}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
      <span aria-live="polite">{loading && stage ? stage.label : label}</span>
      {loading && stages.length > 1 && (
        <span className="ml-0.5 flex shrink-0 gap-0.5" aria-hidden="true">
          {stages.map((s, i) => (
            <span
              key={s.label}
              className={cn(
                'h-1 w-1 rounded-full transition-colors',
                i <= stageIndex ? 'bg-muted-foreground' : 'bg-muted-foreground/25',
              )}
            />
          ))}
        </span>
      )}
    </Button>
  );
}
