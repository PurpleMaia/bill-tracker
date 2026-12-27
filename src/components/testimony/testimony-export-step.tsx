'use client';

import { useEffect, useState } from 'react';
import type { BillDetails } from '@/types/legislation';
import type { TestimonyMeta } from '@/lib/testimony-export/blocks';
import { blocksToPlainText, composeHeaderLines, tiptapToBlocks } from '@/lib/testimony-export/blocks';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import { downloadBlob } from '@/lib/testimony-export/download';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { useTrack } from '@/hooks/use-track';
import { TestimonyPreview } from './testimony-preview';
import type { TestimonyHeaderValue } from './testimony-header-form';
import { Check, Copy, Save, Loader2 } from 'lucide-react';

interface TestimonyExportStepProps {
  bill: BillDetails;
  form: TestimonyHeaderValue;
  contentJson: unknown;
  /** The committee hearing this testimony, for the letterhead. */
  committee: string | null;
  /** When it was marked submitted; the letterhead keeps that date. */
  submittedAt?: string | null;
  /** What sits above the buttons: what to do here, or that it was already sent. */
  intro: React.ReactNode;
}

/** The testimony as it will print, with the ways to take it to the Capitol site. */
export function TestimonyExportStep({ bill, form, contentJson, committee, submittedAt, intro }: TestimonyExportStepProps) {
  const [generating, setGenerating] = useState<'pdf' | 'docx' | null>(null);
  const track = useTrack();
  const [copied, setCopied] = useState(false);
  const hasFont = JSON.stringify(contentJson ?? null).includes('"fontFamily":"');

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const meta: TestimonyMeta = {
    billNumber: bill.bill_number,
    billTitle: bill.bill_title,
    committee,
    position: form.position,
    authorName: form.authorName || 'Anonymous',
    organization: form.organization,
    dateStr: (submittedAt ? new Date(submittedAt) : new Date()).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric', timeZone: HAWAII_TIME_ZONE,
    }),
  };

  const handleDownload = async (format: 'pdf' | 'docx') => {
    setGenerating(format);
    try {
      const blocks = tiptapToBlocks(contentJson);
      const filename = `${bill.bill_number.replace(/\s+/g, '')}-testimony.${format}`;
      if (format === 'pdf') {
        const { generateTestimonyPdf } = await import('@/lib/testimony-export/to-pdf');
        downloadBlob(await generateTestimonyPdf(meta, blocks), filename);
      } else {
        const { generateTestimonyDocx } = await import('@/lib/testimony-export/to-docx');
        downloadBlob(await generateTestimonyDocx(meta, blocks), filename);
      }
      track('testimony_exported', { format });
    } catch (error) {
      console.error('Testimony export failed:', error);
      toast({ title: 'Export failed', description: `Could not generate the ${format.toUpperCase()} file.`, variant: 'destructive' });
    } finally {
      setGenerating(null);
    }
  };

  const handleCopy = async () => {
    try {
      const text = [
        composeHeaderLines(meta).join('\n'),
        blocksToPlainText(tiptapToBlocks(contentJson)),
      ]
        .filter(Boolean)
        .join('\n\n');
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch (error) {
      console.error('Testimony copy failed:', error);
      toast({ title: 'Copy failed', description: 'Could not copy the testimony text to the clipboard.', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {intro}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="flex-auto px-2 sm:flex-none sm:px-4" onClick={handleCopy} aria-live="polite">
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy text'}
          </Button>
          <Button variant="outline" className="flex-auto px-2 sm:flex-none sm:px-4" disabled={generating !== null} onClick={() => handleDownload('pdf')} aria-label="Download as PDF">
            {generating === 'pdf' ? <Loader2 className="animate-spin" /> : <Save />}
            PDF
          </Button>
          <Button variant="outline" className="flex-auto px-2 sm:flex-none sm:px-4" disabled={generating !== null} onClick={() => handleDownload('docx')} aria-label="Download as Document (Word)">
            {generating === 'docx' ? <Loader2 className="animate-spin" /> : <Save />}
            Document
          </Button>
        </div>
        {hasFont && <p className="text-[13px] text-muted-foreground">The document keeps the font you picked. The PDF uses a standard one.</p>}
      </div>

      <TestimonyPreview meta={meta} contentJson={contentJson} />
    </div>
  );
}
