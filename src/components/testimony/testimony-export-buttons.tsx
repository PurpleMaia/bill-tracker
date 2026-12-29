'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Save } from 'lucide-react';
import type { TestimonyMeta } from '@/lib/testimony-export/blocks';
import { blocksToPlainText, composeHeaderLines, tiptapToBlocks } from '@/lib/testimony-export/blocks';
import { downloadBlob } from '@/lib/testimony-export/download';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { useTrack } from '@/hooks/use-track';

const BUTTON = 'flex-auto px-2 sm:flex-none sm:px-4';

/** The ways to take a testimony to the Capitol site: copy it, or save it as a file. */
export function TestimonyExportButtons({ meta, contentJson }: { meta: TestimonyMeta; contentJson: unknown }) {
  const [generating, setGenerating] = useState<'pdf' | 'docx' | null>(null);
  const track = useTrack();
  const [copied, setCopied] = useState(false);
  const hasFont = JSON.stringify(contentJson ?? null).includes('"fontFamily":"');

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleDownload = async (format: 'pdf' | 'docx') => {
    setGenerating(format);
    try {
      const blocks = tiptapToBlocks(contentJson);
      const filename = `${meta.billNumber.replace(/\s+/g, '')}-testimony.${format}`;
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
      const text = [composeHeaderLines(meta).join('\n'), blocksToPlainText(tiptapToBlocks(contentJson))]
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
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className={BUTTON} onClick={handleCopy} aria-live="polite">
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : 'Copy text'}
        </Button>
        <Button variant="outline" className={BUTTON} disabled={generating !== null} onClick={() => handleDownload('pdf')} aria-label="Download as PDF">
          {generating === 'pdf' ? <Loader2 className="animate-spin" /> : <Save />}
          PDF
        </Button>
        <Button variant="outline" className={BUTTON} disabled={generating !== null} onClick={() => handleDownload('docx')} aria-label="Download as Document (Word)">
          {generating === 'docx' ? <Loader2 className="animate-spin" /> : <Save />}
          Document
        </Button>
      </div>
      {hasFont && <p className="text-[13px] text-muted-foreground">The document keeps the font you picked. The PDF uses a standard one.</p>}
    </div>
  );
}
