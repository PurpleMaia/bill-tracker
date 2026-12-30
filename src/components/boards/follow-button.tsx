'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import { LoginLink } from '@/components/auth/login-link';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useFollowOrg } from '@/hooks/use-community';

/** Follow or Following. Signed out it goes to log in, which finishes the follow. */
export function FollowButton({ org, following, onChange }: {
  org: { tenantId: string; name: string };
  /** Null while it is being looked up. */
  following: boolean | null;
  onChange?: (following: boolean) => void;
}) {
  const { user } = useAuth();
  const followOrg = useFollowOrg();
  const [busy, setBusy] = useState(false);
  // One width for both words, so pressing it moves nothing.
  const box = 'min-w-[116px] shrink-0 max-md:h-11';

  if (!user) {
    return (
      <Button asChild size="sm" variant="outline" className={box}>
        <LoginLink intent={{ kind: 'follow', org: { tenantId: org.tenantId, name: org.name } }} aria-label={`Follow ${org.name}`}>
          <Star aria-hidden="true" />
          Follow
        </LoginLink>
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      variant="outline"
      className={box}
      disabled={busy || following === null}
      aria-pressed={!!following}
      aria-label={`${following ? 'Following' : 'Follow'} ${org.name}`}
      onClick={async () => {
        setBusy(true);
        if (await followOrg(org, !following)) onChange?.(!following);
        setBusy(false);
      }}
    >
      {/* The Following tab's star, filled once you follow. */}
      <Star aria-hidden="true" className={following ? 'fill-current' : undefined} />
      {following ? 'Following' : 'Follow'}
    </Button>
  );
}
