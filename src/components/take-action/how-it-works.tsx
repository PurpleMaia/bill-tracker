'use client';

import type { ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

/** "How it works" in the title panel: the steps, one press away instead of beside every list. */
export function HowItWorks({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger className="rounded-sm font-bold underline underline-offset-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground">
        How it works
      </DialogTrigger>
      <DialogContent
        className="md:max-w-lg"
        // Focus would otherwise land in the testimony video, where Escape can't close this.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function HelpSteps({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((step, i) => (
        <li key={step.title} className="flex gap-3 text-sm">
          <span className="w-4 shrink-0 text-right font-bold text-primary" aria-hidden="true">{i + 1}</span>
          <div>
            <p className="font-bold">{step.title}</p>
            <p>{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
