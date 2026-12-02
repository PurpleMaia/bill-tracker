/**
 * Shared settings for the error-tracking SDK (Sentry SDK, reporting to Better
 * Stack). Used by both the server (`src/instrumentation.ts`) and the browser
 * (`src/instrumentation-client.ts`) so the two can never drift apart on privacy.
 *
 * Error tracking is off unless NEXT_PUBLIC_SENTRY_DSN is set. The DSN is a
 * write-only ingest address, safe to expose to the browser.
 */
import type { ErrorEvent } from '@sentry/nextjs';
import { environmentFromAppUrl, scrubEvent, type ScrubbableEvent } from '@/lib/core/error-scrub';

export const ERROR_TRACKING_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

export const errorTrackingOptions = {
  dsn: ERROR_TRACKING_DSN,
  enabled: Boolean(ERROR_TRACKING_DSN),
  environment: environmentFromAppUrl(process.env.NEXT_PUBLIC_APP_URL),
  // Errors only: no performance tracing, session replay or log forwarding.
  tracesSampleRate: 0,
  // Never attach IP addresses, cookies or user details.
  sendDefaultPii: false,
  // Last line of defence — see src/lib/core/error-scrub.ts for what is removed.
  // (The scrubber is typed structurally so it stays free of the SDK; it returns the same object.)
  beforeSend: (event: ErrorEvent): ErrorEvent => {
    scrubEvent(event as unknown as ScrubbableEvent);
    return event;
  },
};
