import { parseSummaryDisplay, type SummarySegment } from '@/lib/ai/summary-display';
import { cn } from '@/lib/core/utils';

/** One run of summary text, with the model's **bold** phrases as <strong>. */
export function SummarySegments({ segments }: { segments: SummarySegment[] }) {
  return (
    <>
      {segments.map((s, j) =>
        s.bold ? (
          <strong key={j} className="font-semibold text-foreground">{s.text}</strong>
        ) : (
          <span key={j}>{s.text}</span>
        ),
      )}
    </>
  );
}

/**
 * Renders a stored AI summary compactly (the Versions & Reports panels):
 * paragraphs with the model's **bold** phrases, then — for a bill-version
 * summary — who it affects, what changed from current law, any description check, and its
 * "Things to know" glossary. The bill details dialog's reading column lays the
 * same parts out as full sections instead (bill-reading.tsx).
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
  const { paragraphs, affects, changes, descriptionCheck, terms } = parseSummaryDisplay(text);
  return (
    <div className={cn('space-y-2', animate && 'animate-fade-in-slow motion-reduce:animate-none', className)}>
      {paragraphs.map((segments, i) => (
        <p key={i} className={paragraphClassName}>
          <SummarySegments segments={segments} />
        </p>
      ))}
      {affects.length > 0 && (
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Who this affects</p>
          <ul className="list-disc space-y-1 pl-4">
            {affects.map((a) => (
              <li key={a.group}>
                <span className="font-semibold text-foreground">{a.group}: </span>
                {a.effect}
              </li>
            ))}
          </ul>
        </div>
      )}
      {changes.length > 0 && (
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">What changed from current law</p>
          <ul className="list-disc space-y-1 pl-4">
            {changes.map((segments, i) => (
              <li key={i}><SummarySegments segments={segments} /></li>
            ))}
          </ul>
        </div>
      )}
      {descriptionCheck && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-amber-900">
          <span className="font-semibold">Official description check: </span>
          {descriptionCheck}
        </p>
      )}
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
