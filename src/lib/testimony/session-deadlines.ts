import type { SessionDeadlines } from '@/lib/bills/dead-bill';
import deadlines2025 from '@/data/session-deadlines-2025.json';
import deadlines2026 from '@/data/session-deadlines-2026.json';
import demoDeadlines from '@/data/session-deadlines-demo.json';

/**
 * Every session calendar we have, keyed by session year. Add a year here when
 * its src/data/session-deadlines-<year>.json is created.
 */
const CALENDARS: Record<number, SessionDeadlines> = Object.fromEntries(
  ([deadlines2025, deadlines2026] as SessionDeadlines[]).map((d) => [d.session, d]),
);

const LATEST_SESSION = Math.max(...Object.keys(CALENDARS).map(Number));

const isDemo = process.env.NEXT_PUBLIC_DEMO_DEADLINES === '1';

/**
 * The current session's deadline calendar, for UI that isn't about one bill
 * (e.g. the testimonies sidebar's session calendar).
 *
 * Set NEXT_PUBLIC_DEMO_DEADLINES=1 to swap in the demo calendar, whose dates
 * sit just ahead of "today" so deadline-driven UI states (countdown tiers,
 * urgency chips) are visible outside the real legislative session. The flag
 * is build-time inlined — restart the dev server after changing it.
 *
 * Server scripts (dead-bill sweeps) intentionally keep importing the real
 * calendar directly, so demo mode never changes which bills get marked dead.
 */
export const SESSION_DEADLINES: SessionDeadlines = (
  isDemo ? demoDeadlines : CALENDARS[LATEST_SESSION]
) as SessionDeadlines;

/**
 * The deadline calendar for a bill's session year. A 2025 bill is judged
 * against the 2025 calendar, not the current one.
 *
 * A missing year, or one with no calendar file, falls back to the current
 * session's calendar (SESSION_DEADLINES, so demo mode still applies there).
 * Demo mode only replaces the current session — past sessions keep their real
 * dates so their failure reasons stay correct.
 */
export function deadlinesForYear(year: number | null | undefined): SessionDeadlines {
  if (year == null || year === LATEST_SESSION) return SESSION_DEADLINES;
  return CALENDARS[year] ?? SESSION_DEADLINES;
}
