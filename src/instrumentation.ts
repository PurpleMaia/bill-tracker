/**
 * Next.js server start-up hook: turns on server-side error tracking.
 * Does nothing unless NEXT_PUBLIC_SENTRY_DSN is set.
 */
import * as Sentry from '@sentry/nextjs';
import { ERROR_TRACKING_DSN, errorTrackingOptions } from '@/services/error-tracking';

export async function register() {
  if (!ERROR_TRACKING_DSN) return;
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  Sentry.init({
    ...errorTrackingOptions,
    integrations: [
      // Routes and actions catch their own errors, log them with console.error
      // and answer 500, so nothing reaches the uncaught-error hook below. Report
      // those logged errors too. An expected outcome (wrong password, duplicate
      // sign-up) must log with console.warn, or it is reported as an error.
      Sentry.captureConsoleIntegration({ levels: ['error'] }),
    ],
  });
}

/** Errors that escape a route, action or server component uncaught. */
export const onRequestError = Sentry.captureRequestError;
