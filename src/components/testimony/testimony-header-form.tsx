'use client';

import { useState } from 'react';
import { PositionPicker } from '@/components/bills/position-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { spacedNumber } from '@/lib/bills/bill-status-line';
import type { TestimonyPosition } from '@/types/testimony';

export interface TestimonyHeaderValue {
  authorName: string;
  organization: string;
  /** Null until the writer chooses. */
  position: TestimonyPosition | null;
}

interface TestimonyHeaderFormProps {
  value: TestimonyHeaderValue;
  onChange: (value: TestimonyHeaderValue) => void;
  billNumber: string;
  /** Who can see this testimony ("Only you can see this"). */
  audience?: string;
  /** Offers to share a private testimony with the org that is open. */
  share?: { orgName: string; onShare: () => void };
}

/**
 * Position, then who the testimony is from. The name is nearly always already
 * right, so it reads as a sentence until "Change" opens the fields.
 */
export function TestimonyHeaderForm({ value, onChange, billNumber, audience, share }: TestimonyHeaderFormProps) {
  const [editing, setEditing] = useState(!value.authorName.trim());

  const visibility = audience && (
    <p className="text-[13px] text-muted-foreground">
      {audience}
      {share && (
        <>
          {'. '}
          <Button variant="link" className="inline h-auto whitespace-normal p-0 text-left text-[13px]" onClick={share.onShare}>
            Share with {share.orgName}
          </Button>
        </>
      )}
    </p>
  );

  return (
    <div className="space-y-3">
      {!value.position && <h2 className="font-display text-lg font-bold tracking-[-0.01em]">Where do you stand on {spacedNumber(billNumber)}?</h2>}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <PositionPicker value={value.position} onChange={(position) => onChange({ ...value, position })} />
        {!editing && (
          <div className="min-w-0 max-w-full sm:text-right">
            <p className="flex min-w-0 max-w-full items-center gap-1 text-sm sm:justify-end">
              <span className="min-w-0 truncate">
                From <b>{value.authorName}</b>, {value.organization.trim() || 'for yourself'}
              </span>
              <Button variant="link" size="sm" className="h-6 shrink-0 px-2" onClick={() => setEditing(true)}>
                Change<span className="sr-only"> name or organization</span>
              </Button>
            </p>
            {visibility}
          </div>
        )}
      </div>
      {editing && (
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="testimony-author">Your name</Label>
            <Input
              id="testimony-author"
              value={value.authorName}
              autoComplete="name"
              onChange={(e) => onChange({ ...value, authorName: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="testimony-org">Organization (optional)</Label>
            <Input
              id="testimony-org"
              value={value.organization}
              placeholder="Leave blank if it’s just you"
              onChange={(e) => onChange({ ...value, organization: e.target.value })}
            />
          </div>
          <Button variant="outline" disabled={!value.authorName.trim()} onClick={() => setEditing(false)}>
            Done
          </Button>
        </div>
      )}
      {editing && visibility}
    </div>
  );
}
