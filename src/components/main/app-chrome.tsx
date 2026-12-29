'use client';

import { SiteHeader, SiteNavRow } from '@/components/landing/site-header';
import { InterestPickerDialog } from '@/components/recommendations/interest-picker-dialog';
import { PageTours } from '@/components/tour/page-tours';
import { WelcomeTour } from '@/components/tour/welcome-tour';
import { useAuth } from '@/hooks/contexts/auth-context';
import { Header } from './header';

/** The app's header for members; the public pages' header for everyone else. */
export function AppHeader() {
  const { user, loading } = useAuth();
  if (user || loading) return <Header />;
  return (
    <>
      <SiteHeader />
      <SiteNavRow />
    </>
  );
}

/** Tours and the topic picker walk through member pages, so only members get them. */
export function MemberOnboarding() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <WelcomeTour />
      <PageTours />
      <InterestPickerDialog />
    </>
  );
}
