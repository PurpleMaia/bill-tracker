'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { AdvocacyHelpLinks } from '@/components/take-action/advocacy-help-links';
import { toast } from '@/hooks/use-toast';
import { NAME_PLACEHOLDER } from '@/lib/legislators/contact-script';

interface ContactMessageProps {
  /** "Email", or "Message" for the Governor's form. */
  writtenLabel: string;
  /** Said under the message, after the reminder to make it personal. */
  tip?: string;
  subject: string;
  body: string;
  onBodyChange: (value: string) => void;
  callScript: string;
  onCallScriptChange: (value: string) => void;
  /** Focused when someone tries to send before adding their name. */
  nameRef: RefObject<HTMLInputElement>;
  /** Stops an unsigned message; true when it did. */
  blocked: () => boolean;
}

/** The message everyone on the list gets, and what to say on the phone. */
export function ContactMessage({
  writtenLabel, tip, subject, body, onBodyChange, callScript, onCallScriptChange, nameRef, blocked,
}: ContactMessageProps) {
  const [tab, setTab] = useState('written');
  const [name, setName] = useState('');
  const unsigned = body.includes(NAME_PLACEHOLDER) || callScript.includes(NAME_PLACEHOLDER);

  const sign = () => {
    const value = name.trim();
    if (!value) return;
    onBodyChange(body.replaceAll(NAME_PLACEHOLDER, value));
    onCallScriptChange(callScript.replaceAll(NAME_PLACEHOLDER, value));
  };

  return (
    <div className="space-y-3">
      <Tabs value={tab} onValueChange={setTab} className="rounded-xl border bg-card" data-flow-tour="email">
        <TabsList className="w-full px-4">
          <TabsTrigger value="written">{writtenLabel}</TabsTrigger>
          <TabsTrigger value="call" data-flow-tour="call">Phone call</TabsTrigger>
        </TabsList>

        {unsigned && (
          <form
            className="flex items-end gap-2 border-b px-4 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              sign();
            }}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor="contact-name">Your name</Label>
              <Input ref={nameRef} id="contact-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <Button type="submit" variant="outline" disabled={!name.trim()}>Add</Button>
          </form>
        )}

        <TabsContent value="written" className="mt-0 px-4 pb-4 pt-3">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm">
              <span className="text-muted-foreground">Subject:</span> <b>{subject}</b>
            </p>
            <CopyButton label="Copy subject" text={subject} />
          </div>
          <ScriptBox label={`${writtenLabel} text`} value={body} onChange={onBodyChange} />
          <div className="mt-2 flex items-start justify-between gap-3">
            <p className="text-sm">Add a sentence about why this matters to you.{tip && ` ${tip}`}</p>
            <CopyButton label="Copy message" text={body} blocked={blocked} />
          </div>
        </TabsContent>
        <TabsContent value="call" className="mt-0 px-4 pb-4 pt-3">
          <p className="text-sm">Say this to whoever answers, or leave it as a voicemail.</p>
          <ScriptBox label="What to say on the phone" value={callScript} onChange={onCallScriptChange} />
        </TabsContent>
      </Tabs>
      <AdvocacyHelpLinks plain />
    </div>
  );
}

/** A text box as tall as its words, so the whole message can be read at once. */
function ScriptBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const fit = () => {
      box.style.height = 'auto';
      box.style.height = `${box.scrollHeight + 4}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);
  return (
    <Textarea
      ref={ref}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="mt-2 resize-none overflow-hidden text-base leading-relaxed"
    />
  );
}

function CopyButton({ label, text, blocked }: { label: string; text: string; blocked?: () => boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      size="xs"
      variant="ghost"
      className="shrink-0 text-[13px]"
      aria-live="polite"
      onClick={async () => {
        if (blocked?.()) return;
        setCopied(await copyText(text));
      }}
    >
      {copied ? <Check /> : <Copy />}
      {copied ? 'Copied' : label}
    </Button>
  );
}

/** Copies text, saying so only if it failed. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    toast({ title: 'Couldn’t copy it', description: 'Select the text and copy it yourself.', variant: 'destructive' });
    return false;
  }
}
