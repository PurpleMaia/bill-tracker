'use client';

import { useAuth } from '@/hooks/contexts/auth-context';
import { UserMenu } from './user-menu';

/** The account menu. Signed-out visitors get SiteHeader instead, so there is no "Log in" here. */
export function AuthHeader() {
  const { user } = useAuth();
  if (!user) return <div className="h-8 w-8 animate-pulse rounded-full bg-gray-200" />;
  return <UserMenu />;
}
