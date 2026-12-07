import type {Metadata} from 'next';
import { Suspense } from 'react';
import { IBM_Plex_Mono, Newsreader, Public_Sans } from 'next/font/google';
import './globals.css';
import { KanbanBoardProvider } from '@/hooks/contexts/kanban-board-context'; // Import the provider
import { Toaster } from "@/components/ui/toaster" // Import Toaster for potential notifications
import { BillsProvider } from '@/hooks/contexts/bills-context';
import { AuthProvider } from '@/hooks/contexts/auth-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/core/react-query';
import { Providers } from '@/lib/core/providers';
import { getInitialAuth } from '@/lib/auth/initial-auth';
import { AuthErrorToast } from '@/components/auth/auth-error-toast';
import { PageViewTracker } from '@/components/analytics/page-view-tracker';




//Wraps entire app with authentication context 
//Makes auth state avalible to all components

// Three voices of type (see the design system README): Newsreader for what a
// bill means, Public Sans for the interface, IBM Plex Mono for what the
// official record says. The `latin` subset includes the ʻokina (U+02BB).
const publicSans = Public_Sans({
  variable: '--font-public-sans',
  subsets: ['latin'],
});

const newsreader = Newsreader({
  variable: '--font-newsreader',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
});

const plexMono = IBM_Plex_Mono({
  variable: '--font-plex-mono',
  subsets: ['latin'],
  weight: ['500', '600'],
});

export const metadata: Metadata = {
  title: 'Hawaiʻi Bill Tracker',
  description: 'Track Hawaiʻi\'s bills. Stay informed, stay engaged, and make your voice heard.',
  manifest: '/manifest.webmanifest',
  icons: {
    // Browser tab favicon (the Food+ logo lives in src/app/favicon.ico).
    icon: '/favicon.ico',
    // iOS home-screen bookmark tile — white background, no transparency.
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    title: 'Bill Tracker',
    statusBarStyle: 'default',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Resolve the session here so the very first paint already knows who the
  // user is. Otherwise every page renders signed-out, then hydrates, then
  // fetches the session — the flash of spinner/skeleton before real content.
  const initialAuth = await getInitialAuth();

  return (
    <html lang="en" suppressHydrationWarning={true}>
      {/* Add suppressHydrationWarning to body to ignore extension-injected attributes */}
      <body className={`${publicSans.variable} ${newsreader.variable} ${plexMono.variable} antialiased`} suppressHydrationWarning={true}>
        <Providers initialAuth={initialAuth}>
          {children}
          {/* App-wide, not in the header: OAuth redirects land on /login or on
              whatever page the user was returning to, including pages outside
              the (main) layout. Suspense because useSearchParams suspends
              during prerender. */}
          <Suspense fallback={null}>
            <AuthErrorToast />
          </Suspense>
          <Suspense fallback={null}>
            <PageViewTracker />
          </Suspense>
        </Providers>
        <Toaster /> {/* Add toaster for notifications */}
      </body>
    </html>
  );
}
