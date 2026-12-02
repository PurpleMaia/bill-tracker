import { db } from '@/db/kysely/client';

/**
 * Cheapest possible round trip to Postgres: proves the pool can get a
 * connection and the schema is there. Resolves on success (an empty `bills`
 * table still counts), rejects if the database is unreachable or the query fails.
 */
export async function pingDatabase(): Promise<void> {
  await db.selectFrom('bills').select('id').limit(1).execute();
}
