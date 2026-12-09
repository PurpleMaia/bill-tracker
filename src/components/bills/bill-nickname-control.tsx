'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { data } from '@/lib/data-client';
import { NICKNAME_MAX, normalizeNickname } from '@/lib/bills/nickname';

interface BillNicknameControlProps {
  billId: string;
  billNumber: string;
  /** The viewer's current nickname for this bill, if any. */
  nickname: string | null;
  /** Whether the viewer tracks the bill — only then may they nickname it. */
  canEdit: boolean;
  signedIn: boolean;
  onSaved: (nickname: string | null) => void;
}

/**
 * The viewer's own nickname for a bill, under the dialog headline. Tracking
 * unlocks it, so an untracked bill gets a one-line nudge instead. Nicknames are
 * personal: they show on the viewer's cards only.
 */
export function BillNicknameControl({
  billId,
  billNumber,
  nickname,
  canEdit,
  signedIn,
  onSaved,
}: BillNicknameControlProps) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(nickname ?? '');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setDraft(nickname ?? '');
  }, [nickname, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  if (!signedIn) return null;

  if (!canEdit) {
    return (
      <p className="mt-1 text-xs text-muted-foreground">
        Track this bill to give it your own nickname.
      </p>
    );
  }

  const save = async (value: string | null) => {
    const parsed = normalizeNickname(value);
    if (!parsed.ok) {
      toast({ title: parsed.error, variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const saved = await data.bills.setNickname({ billId, nickname: parsed.value });
      onSaved(saved);
      setEditing(false);
      toast({ title: saved ? `Nickname saved for ${billNumber}` : `Nickname removed from ${billNumber}`, duration: 3000 });
    } catch (e: any) {
      toast({ title: 'Could not save nickname', description: e?.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        <Pencil className="h-3 w-3" aria-hidden="true" />
        {nickname ? 'Edit nickname' : 'Add a nickname'}
      </button>
    );
  }

  return (
    <form
      className="mt-1.5 flex flex-wrap items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        void save(draft);
      }}
    >
      <Input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation(); // keep the dialog open
            setEditing(false);
          }
        }}
        maxLength={NICKNAME_MAX}
        placeholder="e.g. Farm-to-school grants"
        aria-label={`Nickname for ${billNumber}`}
        disabled={saving}
        className="h-8 w-56 max-w-full text-sm"
      />
      <Button type="submit" size="sm" className="h-8" disabled={saving}>
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
      </Button>
      <Button type="button" size="sm" variant="ghost" className="h-8" disabled={saving} onClick={() => setEditing(false)}>
        Cancel
      </Button>
      {nickname && (
        <Button type="button" size="sm" variant="ghost" className="h-8 text-destructive" disabled={saving} onClick={() => void save(null)}>
          Remove
        </Button>
      )}
      <span className="basis-full text-[11px] text-muted-foreground">Only you see your nicknames.</span>
    </form>
  );
}
