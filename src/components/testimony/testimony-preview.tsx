'use client';

import { useMemo } from 'react';
import { generateHTML } from '@tiptap/core';
import { testimonyExtensions } from '@/lib/testimony/tiptap-extensions';
import type { TestimonyMeta } from '@/lib/testimony-export/blocks';
import { composeHeaderLines } from '@/lib/testimony-export/blocks';
import { cn } from '@/lib/core/utils';

interface TestimonyPreviewProps {
  meta: TestimonyMeta;
  contentJson: unknown;
}

export function TestimonyPreview({ meta, contentJson }: TestimonyPreviewProps) {
  const bodyHtml = useMemo(() => {
    try {
      return generateHTML(contentJson as Record<string, unknown>, testimonyExtensions);
    } catch {
      return '<p></p>';
    }
  }, [contentJson]);

  const headerLines = composeHeaderLines(meta);

  return (
    <div className="rounded-sm border bg-white px-5 py-8 shadow-sm sm:px-12 sm:py-12">
      <div className="mb-6 space-y-0.5 text-center">
        {headerLines.map((line, index) => (
          <p key={index} className={cn('text-base', index === 0 && 'font-semibold')}>
            {line}
          </p>
        ))}
      </div>
      <div
        className={cn(
          'text-base leading-relaxed',
          '[&_h1]:text-3xl [&_h1]:font-bold [&_h1]:my-3',
          '[&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:my-3',
          '[&_h3]:text-xl [&_h3]:font-semibold [&_h3]:my-2',
          '[&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6',
        )}
        // Content is the user's own Tiptap doc; generateHTML escapes text nodes.
        dangerouslySetInnerHTML={{ __html: bodyHtml }}
      />
    </div>
  );
}
