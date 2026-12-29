'use client';

import type { TestimonyMeta } from '@/lib/testimony-export/blocks';
import { TestimonyExportButtons } from './testimony-export-buttons';
import { TestimonyPreview } from './testimony-preview';

interface TestimonyExportStepProps {
  meta: TestimonyMeta;
  contentJson: unknown;
  /** What sits above the buttons: what to do here, or that it was already sent. */
  intro: React.ReactNode;
}

/** The testimony as it will print, with the ways to take it to the Capitol site. */
export function TestimonyExportStep({ meta, contentJson, intro }: TestimonyExportStepProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {intro}
        <TestimonyExportButtons meta={meta} contentJson={contentJson} />
      </div>

      <TestimonyPreview meta={meta} contentJson={contentJson} />
    </div>
  );
}
