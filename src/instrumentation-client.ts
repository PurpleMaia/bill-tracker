/**
 * Next.js browser start-up hook: turns on client-side error tracking.
 * Does nothing unless NEXT_PUBLIC_SENTRY_DSN was set when the app was built.
 *
 * Reports uncaught errors and unhandled promise rejections only. Browser
 * console.error output is not reported (too noisy to be useful).
 */
import * as Sentry from '@sentry/nextjs';
import { ERROR_TRACKING_DSN, errorTrackingOptions } from '@/services/error-tracking';

if (ERROR_TRACKING_DSN) {
  Sentry.init(errorTrackingOptions);
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
