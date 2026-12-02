import { NextResponse } from 'next/server';
import { pingDatabase } from '@/db/queries/health';

// Never prerender or cache: every request must reflect the app as it is right now.
export const dynamic = 'force-dynamic';

// The DB pool allows 10s to connect plus driver retries; a health probe should
// answer well before a monitor's own timeout, so give up on the database early.
const DB_TIMEOUT_MS = 5000;

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Liveness + database check for uptime monitors. Public and unauthenticated on
 * purpose, so it reports only ok/down — no versions, hostnames or error text.
 *
 *   200 { status: 'ok',   database: 'ok' }    app is up and can query Postgres
 *   503 { status: 'down', database: 'down' }  app is up but Postgres is unreachable
 *
 * No response at all (timeout / connection refused) means the app itself is down.
 */
export async function GET() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      pingDatabase(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${DB_TIMEOUT_MS}ms`)), DB_TIMEOUT_MS);
      }),
    ]);
    return NextResponse.json({ status: 'ok', database: 'ok' }, { status: 200, headers: NO_STORE });
  } catch (error) {
    console.error('Health check failed: database unreachable:', error);
    return NextResponse.json({ status: 'down', database: 'down' }, { status: 503, headers: NO_STORE });
  } finally {
    clearTimeout(timer);
  }
}
