import { parseSummaryDisplay } from '@/lib/ai/summary-display';
import { cn } from '@/lib/core/utils';

/**
 * Renders a stored AI summary: paragraphs with the model's **bold** phrases,
 * then its "Things to know" (jargon and current law) as a short glossary.
 * Model output is only ever rendered as text nodes (see parseSummaryDisplay), never as HTML.
 *
 * `animate` slowly fades the whole summary in — meant for a summary that was JUST
 * generated, not one loaded from cache. Key the component by the text so a
 * regenerated summary replays it.
 */
export function RichSummary({
  text,
  className,
  paragraphClassName,
  animate = false,
}: {
  text: string;
  className?: string;
  paragraphClassName?: string;
  animate?: boolean;
}) {
  const { paragraphs, terms } = parseSummaryDisplay(text);
  return (
    <div className={cn('space-y-2', animate && 'animate-fade-in-slow motion-reduce:animate-none', className)}>
      {paragraphs.map((segments, i) => (
        <p key={i} className={paragraphClassName}>
          {segments.map((s, j) =>
            s.bold ? (
              <strong key={j} className="font-semibold text-foreground">{s.text}</strong>
            ) : (
              <span key={j}>{s.text}</span>
            ),
          )}
        </p>
      ))}
      {terms.length > 0 && (
        <div className="rounded-md bg-muted/50 px-2.5 py-2">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Things to know</p>
          <dl className="space-y-1 text-xs leading-snug">
            {terms.map((t) => (
              <div key={t.term}>
                <dt className="inline font-semibold text-foreground">{t.term}: </dt>
                <dd className="inline text-muted-foreground">{t.definition}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
