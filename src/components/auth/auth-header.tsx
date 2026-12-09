'use client';

import Link from 'next/link';
import { CircleHelp, LogIn, MessageSquareText } from 'lucide-react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { FEEDBACK_FORM_URL } from '@/lib/core/feedback';
import { LoginLink } from './login-link';
import { UserMenu } from './user-menu';

export function AuthHeader() {

  //gets auth state from context
  const { user, loading } = useAuth();

  //shows loading spinner while checking auth
  if (loading) {
    return (
      <div className="flex items-center space-x-4">
        <div className="h-8 w-8 animate-pulse rounded-full bg-gray-200" />
      </div>
    );
  }


  //sows different UI based on auth states
  return (
    <div className="flex items-center space-x-4 ">
      {user ? (
        <UserMenu />   //shows user menu if logged in
      ) : (
        // Signed-out users have no account menu, so the Guide and feedback links
        // live here (for signed-in users both are in the account menu). They sit
        // to the LEFT of Login as transparent, white icon-only buttons so they
        // read as secondary; Login stays the one solid button and anchors the
        // right edge. Labels are carried by the tooltip + aria-label. The login
        // page offers sign-up.
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="h-10 w-10 text-primary hover:bg-secondary hover:text-primary"
              >
                <Link href="/guide" aria-label="Guide">
                  <CircleHelp className="h-5 w-5" />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Guide</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="h-10 w-10 text-primary hover:bg-secondary hover:text-primary"
              >
                <a href={FEEDBACK_FORM_URL} target="_blank" rel="noopener noreferrer" aria-label="Feedback (opens in new tab)">
                  <MessageSquareText className="h-5 w-5" />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Feedback</TooltipContent>
          </Tooltip>
          <Button asChild variant="outline" className="h-10 bg-paper-raised text-primary shadow-sm">
            <LoginLink>
              <LogIn className="mr-1" />
              Login
            </LoginLink>
          </Button>
        </div>
      )}
    </div>
  );
}