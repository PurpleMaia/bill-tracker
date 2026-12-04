/**
 * Moves bills sitting in a deferred status (deferred1, crossoverDeferred2, …)
 * to the matching scheduled status and marks them dead.
 *
 * Only for bills whose deferral was permanent: a bill with a later
 * non-deferral status line (heard again, passed, became law) recovered and is
 * left alone. Scoped to one session year so a run never touches other years.
 *
 * Run (uses DATABASE_URL via src/db/kysely/client):
 *   npx tsx scripts/reclassify-dead-bills.ts --year 2026 [--dry-run]
 */
import { db } from '@/db/kysely/client';
import { recomputeCurrentCommittee } from '@/db/queries/legislator-links';
import { findPermanentDeferral } from '@/lib/bills/dead-bill';
import type { StatusUpdate } from '@/lib/bills/dead-bill';
import type { BillStatus } from '@/db/types';

/**
 * Maps deferred statuses to their corresponding scheduled status.
 * A bill that was deferred at a committee hearing was last "scheduled"
 * for that hearing — that's the accurate status to display with the dead flag.
 */
const DEFERRED_TO_SCHEDULED: Record<string, BillStatus> = {
  deferred1: 'scheduled1',
  deferred2: 'scheduled2',
  deferred3: 'scheduled3',
  crossoverDeferred1: 'crossoverScheduled1',
  crossoverDeferred2: 'crossoverScheduled2',
  crossoverDeferred3: 'crossoverScheduled3',
  conferenceDeferred: 'conferenceScheduled',
};

const DEFERRED_STATUSES = Object.keys(DEFERRED_TO_SCHEDULED) as BillStatus[];

function parseArgs(argv: string[]) {
  const dryRun = argv.includes('--dry-run');
  const i = argv.indexOf('--year');
  const year = i >= 0 ? Number(argv[i + 1]) : NaN;
  if (!Number.isInteger(year)) {
    throw new Error('Usage: tsx scripts/reclassify-dead-bills.ts --year <session-year> [--dry-run]');
  }
  return { dryRun, year };
}

async function main() {
  const { dryRun, year } = parseArgs(process.argv.slice(2));
  console.log(`Reclassifying deferred bills — session ${year}${dryRun ? ' [DRY RUN]' : ''}\n`);

  const bills = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'bill_status'])
    .where('year', '=', year)
    .where('bill_status', 'in', DEFERRED_STATUSES)
    .orderBy('bill_number')
    .execute();

  let reclassified = 0;
  let recovered = 0;

  for (const bill of bills) {
    const statusUpdates: StatusUpdate[] = await db
      .selectFrom('status_updates')
      .select(['statustext', 'date', 'chamber'])
      .where('bill_id', '=', bill.id)
      .execute();

    if (!findPermanentDeferral(statusUpdates)) {
      console.log(`  ${bill.bill_number}: skipped — not permanently deferred (recovered or temporary)`);
      recovered++;
      continue;
    }

    const scheduled = DEFERRED_TO_SCHEDULED[bill.bill_status as string];
    console.log(`  ${bill.bill_number}: ${bill.bill_status} → ${scheduled}, dead`);
    reclassified++;
    if (dryRun) continue;

    await db
      .updateTable('bills')
      .set({ bill_status: scheduled, dead: true })
      .where('id', '=', bill.id)
      .execute();
    // A dead bill waits in no committee (see currentCommitteeStep).
    await recomputeCurrentCommittee(bill.id);
  }

  console.log(`\n=== Summary ===`);
  console.log(`Reclassified: ${reclassified}${dryRun ? ' (dry run, nothing written)' : ''}`);
  console.log(`Skipped:      ${recovered}`);

  await db.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
