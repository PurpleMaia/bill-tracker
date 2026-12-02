/**
 * Strips personal data from an error report before it leaves the app for the
 * error-tracking service. Pure: no SDK import, no I/O.
 *
 * What is removed and why:
 *  - the user, request headers, cookies and request body: sessions, passwords
 *    and testimony text travel in these;
 *  - query strings and URL fragments: invite and password-reset tokens live in
 *    them (`/register?invite=…`, `/reset-password?token=…`);
 *  - everything after the first argument of a captured `console.error`: the
 *    first is the fixed label, the rest are the values logged beside it
 *    (usernames, ids, whole objects);
 *  - email addresses anywhere in the remaining text.
 *
 * What is kept: the error type, message, stack trace, the request method and
 * path, and navigation/network breadcrumbs (with their URLs cleaned the same
 * way). Console breadcrumbs are dropped.
 *
 * Known limit, kept on purpose: when an `Error` object is passed to
 * `console.error`, the SDK reports that error itself, and its message is sent
 * with only emails redacted. The message is what makes a report usable, so it
 * is not replaced by the label. Whatever a database or upstream error puts in
 * its message therefore leaves the app; do not throw errors whose message
 * holds personal data.
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const REDACTED_EMAIL = '[email]';

/** Context keys that hold a URL or path (`request_path`, `url`, …). */
const URL_LIKE_KEY = /url|path/i;

/** Breadcrumb `data` keys that hold a URL. */
const URL_KEYS = ['url', 'from', 'to'] as const;

export interface ScrubbableEvent {
  user?: unknown;
  /** `'console'` when the report came from a captured console call. */
  logger?: string;
  message?: string;
  request?: {
    url?: string;
    query_string?: unknown;
    cookies?: unknown;
    headers?: unknown;
    data?: unknown;
    [key: string]: unknown;
  };
  /** Extra context blocks, e.g. `contexts.nextjs.request_path` on uncaught request errors. */
  contexts?: Record<string, Record<string, unknown> | undefined>;
  exception?: { values?: Array<{ value?: string; [key: string]: unknown }> };
  breadcrumbs?: Array<{ category?: string; message?: string; data?: Record<string, unknown>; [key: string]: unknown }>;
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
  // Console output from earlier in the request can hold anything that was logged.
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.filter((crumb) => crumb.category !== 'console');
  }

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

  // Context blocks repeat the request URL (Next.js puts the full path, query
  // string included, in `contexts.nextjs.request_path`).
  for (const context of Object.values(event.contexts ?? {})) {
    if (!context || typeof context !== 'object') continue;
    for (const [key, value] of Object.entries(context)) {
      if (typeof value === 'string' && URL_LIKE_KEY.test(key)) {
        context[key] = redactEmails(stripUrlQuery(value));
      }
    }
  }

  // A captured console call arrives with every argument joined into the message.
  // Keep only the first one: `console.error('Label:', username)` -> `Label:`.
  if (event.logger === 'console') {
    const joined = event.message;
    const first = Array.isArray(event.extra?.arguments) ? event.extra.arguments[0] : undefined;
    const label = typeof first === 'string' ? first.trim() : 'console.error (details removed)';
    event.message = label;
    // With stack traces attached, the SDK repeats the joined text as an exception.
    for (const exception of event.exception?.values ?? []) {
      if (joined !== undefined && exception.value === joined) exception.value = label;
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
