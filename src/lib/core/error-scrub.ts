/**
 * Strips personal data from an error report before it leaves the app for the
 * error-tracking service. Pure: no SDK import, no I/O.
 *
 * What is removed and why:
 *  - the user, request headers, cookies and request body: sessions, passwords
 *    and testimony text travel in these;
 *  - query strings and URL fragments: invite and password-reset tokens live in
 *    them (`/register?invite=…`, `/reset-password?token=…`);
 *  - raw console arguments: whole objects logged next to an error;
 *  - email addresses anywhere in the remaining text.
 *
 * What is kept: the error type, message, stack trace, the request method and
 * path, and breadcrumbs (with their URLs cleaned the same way).
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const REDACTED_EMAIL = '[email]';

/** Breadcrumb `data` keys that hold a URL. */
const URL_KEYS = ['url', 'from', 'to'] as const;

export interface ScrubbableEvent {
  user?: unknown;
  message?: string;
  request?: {
    url?: string;
    query_string?: unknown;
    cookies?: unknown;
    headers?: unknown;
    data?: unknown;
    [key: string]: unknown;
  };
  exception?: { values?: Array<{ value?: string; [key: string]: unknown }> };
  breadcrumbs?: Array<{ message?: string; data?: Record<string, unknown>; [key: string]: unknown }>;
  extra?: Record<string, unknown>;
  [key: string]: unknown;
}

/** Replace every email address in a string. */
export function redactEmails(text: string): string {
  return text.replace(EMAIL, REDACTED_EMAIL);
}

/** Drop the query string and fragment from a URL or path. */
export function stripUrlQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

/** Returns the same event object, cleaned in place. */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  delete event.user;

  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
    if (typeof event.request.url === 'string') {
      event.request.url = stripUrlQuery(event.request.url);
    }
  }

  if (typeof event.message === 'string') {
    event.message = redactEmails(event.message);
  }

  for (const exception of event.exception?.values ?? []) {
    if (typeof exception.value === 'string') {
      exception.value = redactEmails(exception.value);
    }
  }

  for (const crumb of event.breadcrumbs ?? []) {
    if (typeof crumb.message === 'string') {
      crumb.message = redactEmails(crumb.message);
    }
    if (crumb.data) {
      // Console breadcrumbs keep the logged values here.
      delete crumb.data.arguments;
      for (const key of URL_KEYS) {
        const value = crumb.data[key];
        if (typeof value === 'string') crumb.data[key] = redactEmails(stripUrlQuery(value));
      }
    }
  }

  // Raw values passed to console.error (the message itself is already kept above).
  if (event.extra) delete event.extra.arguments;

  return event;
}

/**
 * Environment label for reports, taken from the app's public URL so no extra
 * setting is needed: `bill-tracker-next.purplemaia.org`, `localhost`, …
 */
export function environmentFromAppUrl(appUrl: string | undefined): string {
  if (!appUrl) return 'unknown';
  try {
    return new URL(appUrl).hostname || 'unknown';
  } catch {
    return 'unknown';
  }
}
