import type {Metadata} from 'next';
import { Suspense } from 'react';
import { Atkinson_Hyperlegible_Next, IBM_Plex_Mono, Libre_Franklin } from 'next/font/google';
import './globals.css';
import { KanbanBoardProvider } from '@/hooks/contexts/kanban-board-context'; // Import the provider
import { Toaster } from "@/components/ui/toaster" // Import Toaster for potential notifications
import { BillsProvider } from '@/hooks/contexts/bills-context';
import { AuthProvider } from '@/hooks/contexts/auth-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/core/react-query';
import { Providers } from '@/lib/core/providers';
import { getAppUrl } from '@/lib/core/app-url';
import { getInitialAuth } from '@/lib/auth/initial-auth';
import { FinishAfterLogin } from '@/components/auth/finish-after-login';
import { AuthErrorToast } from '@/components/auth/auth-error-toast';
import { PageFade } from '@/components/main/page-fade';
import { PageViewTracker } from '@/components/analytics/page-view-tracker';




//Wraps entire app with authentication context 
//Makes auth state avalible to all components

// Three voices of type (see docs/design/design-system.md): Libre Franklin for
// headlines, Atkinson Hyperlegible Next for the interface, IBM Plex Mono for
// what the official record says. All three carry the ʻokina (U+02BB) in the
// `latin` subset, so "Hawaiʻi" never falls back to a second font.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: '--font-atkinson',
  subsets: ['latin'],
});

const franklin = Libre_Franklin({
  variable: '--font-franklin',
  subsets: ['latin'],
  weight: ['600', '700', '800'],
});

const plexMono = IBM_Plex_Mono({
  variable: '--font-plex-mono',
  subsets: ['latin'],
  weight: ['500', '600'],
});

export const metadata: Metadata = {
  // Link previews need absolute addresses. Their picture is src/app/opengraph-image.png.
  metadataBase: new URL(getAppUrl()),
  openGraph: { siteName: 'Hawaiʻi Bill Tracker', type: 'website' },
  // The browser tab says this on every page, so pages don't set a title of their own.
  title: 'Hawaiʻi Bill Tracker',
  description: 'Track Hawaiʻi\'s bills. Stay informed, stay engaged, and make your voice heard.',
  manifest: '/manifest.webmanifest',
  icons: {
    // Browser tab favicon: the Food+ mark in Olive Green (public/favicon.svg,
    // a copy of public/brand/foodplus-olive.svg), with src/app/favicon.ico as
    // the fallback for browsers without SVG favicons.
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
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
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning={true}>
      {/* Add suppressHydrationWarning to body to ignore extension-injected attributes */}
      <body className={`${atkinson.variable} ${franklin.variable} ${plexMono.variable} antialiased`} suppressHydrationWarning={true}>
        <Providers initialAuth={initialAuth}>
          {children}
          <PageFade />
          {/* App-wide, not in the header: OAuth redirects land on /login or on
              whatever page the user was returning to, including pages outside
              the (main) layout. Suspense because useSearchParams suspends
              during prerender. */}
          <Suspense fallback={null}>
            <AuthErrorToast />
          </Suspense>
          <FinishAfterLogin />
          <Suspense fallback={null}>
            <PageViewTracker />
          </Suspense>
        </Providers>
        <Toaster /> {/* Add toaster for notifications */}
      </body>
    </html>
  );
}
