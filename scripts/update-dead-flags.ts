/**
 * Re-evaluates bills.dead for every bill in one session year with isBillDead,
 * using that year's deadlines from src/data/session-deadlines-<year>.json.
 *
 * Run (uses DATABASE_URL via src/db/kysely/client):
 *   npx tsx scripts/update-dead-flags.ts --year 2026 [--dry-run]
 */
import fs from 'fs';
import path from 'path';
import { db } from '@/db/kysely/client';
import { recomputeCurrentCommittee } from '@/db/queries/legislator-links';
import { isBillDead } from '@/lib/bills/dead-bill';
import type { SessionDeadlines, StatusUpdate } from '@/lib/bills/dead-bill';
import type { BillStatus } from '@/db/types';

function parseArgs(argv: string[]) {
  const dryRun = argv.includes('--dry-run');
  const i = argv.indexOf('--year');
  const year = i >= 0 ? Number(argv[i + 1]) : NaN;
  if (!Number.isInteger(year)) {
    throw new Error('Usage: tsx scripts/update-dead-flags.ts --year <session-year> [--dry-run]');
  }
  return { dryRun, year };
}

function loadDeadlines(year: number): SessionDeadlines {
  const file = path.join(__dirname, '..', 'src', 'data', `session-deadlines-${year}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(`No deadlines file for ${year}: ${file} (create it with scripts/parse-session-calendar.ts)`);
  }
  const deadlines = JSON.parse(fs.readFileSync(file, 'utf8')) as SessionDeadlines;
  if (deadlines.session !== year) {
    throw new Error(`${file} is for session ${deadlines.session}, not ${year}`);
  }
  return deadlines;
}

async function main() {
  const { dryRun, year } = parseArgs(process.argv.slice(2));
  const deadlines = loadDeadlines(year);
  const today = new Date().toISOString().split('T')[0];
  console.log(`Dead-bill sweep — session ${year}, as of ${today}${dryRun ? ' [DRY RUN]' : ''}\n`);

  // Fetch all bills that have the required fields
  const bills = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'bill_status', 'committee_assignment', 'dead'])
    .where('bill_number', 'is not', null)
    .where('bill_status', 'is not', null)
    .where('year', '=', deadlines.session)
    .orderBy('bill_number')
    .execute();

  console.log(`Found ${bills.length} bills to evaluate.\n`);

  let flaggedDead = 0;
  let flaggedAlive = 0;
  let unchanged = 0;
  let errors = 0;

  for (const bill of bills) {
    try {
      // Fetch status updates for this bill
      const statusUpdates: StatusUpdate[] = await db
        .selectFrom('status_updates')
        .select(['statustext', 'date', 'chamber'])
        .where('bill_id', '=', bill.id)
        .orderBy('date', 'asc')
        .execute();

      const result = isBillDead(
        {
          bill_number: bill.bill_number!,
          bill_status: bill.bill_status as BillStatus,
          committee_assignment: bill.committee_assignment,
        },
        statusUpdates,
        deadlines,
        today,
      );

      // Only update if the flag changed
      if (result.dead !== bill.dead) {
        if (!dryRun) {
          await db
            .updateTable('bills')
            .set({ dead: result.dead })
            .where('id', '=', bill.id)
            .execute();
          // current_committee is derived from `dead`, so refresh it with the flag.
          await recomputeCurrentCommittee(bill.id);
        }

        const action = result.dead ? 'DEAD' : 'ALIVE';
        console.log(`  ${bill.bill_number}: ${action} — ${result.reason}`);

        if (result.dead) flaggedDead++;
        else flaggedAlive++;
      } else {
        unchanged++;
      }
    } catch (err) {
      console.error(`  ${bill.bill_number}: ERROR — ${err}`);
      errors++;
    }
  }

  console.log(`\n=== Summary ===${dryRun ? ' (dry run, nothing written)' : ''}`);
  console.log(`Newly flagged DEAD:  ${flaggedDead}`);
  console.log(`Newly flagged ALIVE: ${flaggedAlive}`);
  console.log(`Unchanged:           ${unchanged}`);
  console.log(`Errors:              ${errors}`);

  await db.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
