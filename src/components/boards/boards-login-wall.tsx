'use client';

import Link from 'next/link';
import { LogIn, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoginLink } from '@/components/auth/login-link';
import { cn } from '@/lib/core/utils';
import { RISE_IN } from '@/lib/core/motion';

/**
 * Gate for the Following tab. Mirrors LoginWall, but sends visitors to
 * /community — the organization list stays public, only the boards
 * themselves require an account.
 */
export function BoardsLoginWall() {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <Card className={cn('w-full max-w-md overflow-hidden rounded-xl text-center shadow-[0_1px_3px_hsl(var(--ink)/0.12)]', RISE_IN)}>
        <div className="h-2 bg-primary" aria-hidden="true" />
        <CardHeader>
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-primary">
            <Lock className="h-6 w-6" />
          </span>
          <CardTitle>Login to see boards you follow</CardTitle>
          <CardDescription>
            Boards from organizations you follow appear here once you log in. You can still
            browse every public organization without an account.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-3">
          <Button asChild variant="act">
            <LoginLink>
              <LogIn className="mr-1" />
              Login
            </LoginLink>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/community">Browse organizations</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
