/**
 * One-off: rewrites bills.committee_assignment for an archived session from
 * each bill's most recent "Referred to …" / "Re-referred to …" status line,
 * so re-referrals are reflected (see latestReferral).
 *
 * committee_assignment belongs to bill-scraper, which copies the Capitol's
 * "current referral" field on every scrape. It never rescrapes archived rows,
 * so only rows with archived = true are touched here; unarchived rows are
 * listed and skipped. Bills with no parseable referral line, or with
 * conflicting referrals on the same latest day, are left alone and listed.
 *
 * Run this before update-dead-flags.ts: the dead-flag sweep reads the number
 * of committees to pick a bill's deadlines.
 *
 * Dry run by default. --apply writes, after saving the old values to
 * scripts/backups/session-committees-<year>-<timestamp>.json.
 *
 *   npx tsx scripts/rebuild-session-committees.ts --year 2025 [--apply]
 */
import fs from 'fs';
import path from 'path';
import { db } from '@/db/kysely/client';
import { recomputeCurrentCommittee } from '@/db/queries/legislator-links';
import { latestReferral } from '@/lib/bills/status-lines';

function parseArgs(argv: string[]) {
  const apply = argv.includes('--apply');
  const i = argv.indexOf('--year');
  const year = i >= 0 ? Number(argv[i + 1]) : NaN;
  if (!Number.isInteger(year)) {
    throw new Error('Usage: tsx scripts/rebuild-session-committees.ts --year <session-year> [--apply]');
  }
  return { apply, year };
}

/** Compare assignments ignoring spacing/case ("AGR,FIN" equals "AGR, FIN"). */
const normalize = (a: string | null) => (a ?? '').toUpperCase().replace(/\s+/g, '');

async function main() {
  const { apply, year } = parseArgs(process.argv.slice(2));
  console.log(`Committee rebuild — ${year}${apply ? '' : ' [DRY RUN]'}\n`);

  const bills = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'archived', 'committee_assignment'])
    .where('year', '=', year)
    .orderBy('bill_number')
    .execute();

  const plans: { id: string; bill_number: string | null; before: string | null; after: string }[] = [];
  const ambiguous: string[] = [];
  const unarchived: string[] = [];
  let noReferral = 0;
  let unchanged = 0;

  for (const bill of bills) {
    const lines = await db
      .selectFrom('status_updates')
      .select(['statustext', 'date'])
      .where('bill_id', '=', bill.id)
      .execute();

    const ref = latestReferral(lines);
    if (ref.kind === 'none') {
      noReferral++;
      continue;
    }
    if (ref.kind === 'ambiguous') {
      ambiguous.push(`${bill.bill_number} on ${ref.date}: ${ref.candidates.join(' | ')}`);
      continue;
    }
    if (normalize(ref.assignment) === normalize(bill.committee_assignment)) {
      unchanged++;
      continue;
    }
    if (!bill.archived) {
      unarchived.push(`${bill.bill_number}: ${bill.committee_assignment} → ${ref.assignment}`);
      continue;
    }

    plans.push({ id: bill.id, bill_number: bill.bill_number, before: bill.committee_assignment, after: ref.assignment });
    console.log(`  ${bill.bill_number}: ${bill.committee_assignment ?? '(none)'} → ${ref.assignment} (line of ${ref.date})`);
  }

  if (apply && plans.length > 0) {
    const dir = path.join(__dirname, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `session-committees-${year}-${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify(plans, null, 2));
    console.log(`\nBackup of old values: ${file}`);

    for (const plan of plans) {
      await db.updateTable('bills').set({ committee_assignment: plan.after }).where('id', '=', plan.id).execute();
      await recomputeCurrentCommittee(plan.id);
    }
  }

  console.log(`\n=== Summary (${bills.length} bills in ${year}) ===`);
  console.log(`To change:          ${plans.length}${apply ? ' (written)' : ' (dry run, nothing written)'}`);
  console.log(`Already matching:   ${unchanged}`);
  console.log(`No referral line:   ${noReferral}`);
  if (ambiguous.length) {
    console.log(`\nConflicting referrals on the same day (left alone):`);
    for (const a of ambiguous) console.log(`  ${a}`);
  }
  if (unarchived.length) {
    console.log(`\nSkipped, not archived (bill-scraper could overwrite them; archive first):`);
    for (const u of unarchived) console.log(`  ${u}`);
  }

  await db.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
