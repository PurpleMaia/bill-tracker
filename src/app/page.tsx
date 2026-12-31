import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LandingPage } from '@/components/landing/landing-page';
import { auth } from '@/lib/auth/session';
import { BILL_PARAM } from '@/lib/bills/bill-dialog-url';

export const metadata: Metadata = {
  description:
    'You know your community. Help shape its laws. Most bills fade out before they become law. The Hawaiʻi Bill Tracker helps you follow the ones you care about and have your say before it’s too late. Join the beta.',
};

/**
 * The public landing page. Signed-in people go straight to Find Bills, so logging
 * in, logging out and the logo can all keep pointing at `/`. So do links to a bill
 * from when Find Bills was the home page (`/?bill=<id>`).
 */
export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if (params[BILL_PARAM] || (await auth())) {
    const query = new URLSearchParams(
      Object.entries(params).flatMap(([key, value]) => [value ?? []].flat().map((v) => [key, v]))
    ).toString();
    redirect(query ? `/find-bills?${query}` : '/find-bills');
  }
  return <LandingPage />;
}
