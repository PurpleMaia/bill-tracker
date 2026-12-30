/**
 * What someone was doing when they were asked to log in, so the login page can
 * name the bill or organization and the app can finish the job afterwards.
 *
 * Kept in sessionStorage, not the URL: finishing "track" or "follow" changes data, and a
 * crafted /login link must never be able to do that. It lasts through a Google
 * sign-in, which comes back in the same tab.
 */
import type { TrackTarget } from '@/lib/bills/track-target';

/** What someone was about to do with a bill. */
export type BillIntentKind = 'track' | 'testimony' | 'contact';

export type LoginIntent =
  | { kind: BillIntentKind; bill: TrackTarget }
  | { kind: 'follow'; org: { tenantId: string; name: string } };

export type StoredIntent = LoginIntent & {
  /** The page they were on, for the login page's Back. */
  from: string;
  at: number;
};

const KEY = 'loginIntent';
/** Long enough to sign up; short enough that a forgotten one doesn't act later. */
const MAX_AGE_MS = 60 * 60 * 1000;

/** The stored intent, or null when it is missing, malformed or too old. */
export function parseLoginIntent(raw: string | null, now: number): StoredIntent | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v?.kind === 'follow') {
      if (typeof v.org?.tenantId !== 'string' || typeof v.org?.name !== 'string') return null;
    } else {
      const known = v?.kind === 'track' || v?.kind === 'testimony' || v?.kind === 'contact';
      if (!known || typeof v.bill?.id !== 'string' || typeof v.bill?.bill_number !== 'string') return null;
    }
    if (typeof v.from !== 'string' || typeof v.at !== 'number' || now - v.at > MAX_AGE_MS) return null;
    return v;
  } catch {
    return null;
  }
}

/** Records why they are logging in; null forgets it (a plain "Log in"). */
export function setLoginIntent(intent: LoginIntent | null): void {
  try {
    if (!intent) return sessionStorage.removeItem(KEY);
    const from = window.location.pathname + window.location.search;
    sessionStorage.setItem(KEY, JSON.stringify({ ...intent, from, at: Date.now() } satisfies StoredIntent));
  } catch {
    // Storage blocked: they still log in and come back, just without the rest.
  }
}

/** The raw value: a stable snapshot for useSyncExternalStore. */
export function readLoginIntent(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Reads and clears it, so it can only be acted on once. */
export function takeLoginIntent(): StoredIntent | null {
  const intent = parseLoginIntent(readLoginIntent(), Date.now());
  setLoginIntent(null);
  return intent;
}
