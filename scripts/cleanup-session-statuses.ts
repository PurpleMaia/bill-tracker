/**
 * One-off: sets the end-of-session status of an archived session's bills from
 * their own status lines (status_updates), without re-scraping.
 *
 *   "Became law without …"          → lawWithoutSignature
 *   "Act ###, on …"                 → governorSigns
 *   "Vetoed …" / "… intent to veto" → vetoList
 *   "Enrolled/Transmitted to Governor" → transmittedGovernor
 * The strongest outcome on any line wins, regardless of line order (see
 * finalStatusFromLines). Bills with no such line are left alone; the dead-flag
 * sweep (update-dead-flags.ts) handles them.
 *
 * For each changed bill it:
 *   1. sets bills.ai_status to that status (the official-record floor that
 *      recomputeDerivedStatus reads — so a later org status change can't drag
 *      the public status back below it);
 *   2. with --org-bills, also sets every org's org_bills.bill_status to it
 *      (org statuses are snapshots; by default they are left as they are);
 *   3. recomputes bills.bill_status (and current_committee) from the above;
 *   4. sets dead = false when the bill was enacted, and dead = true when its
 *      lines stop at "transmitted to Governor" (no Act, veto or law line
 *      followed, so it failed there).
 *
 * Only rows with archived = true are touched: bill-scraper never rescrapes
 * archived rows, so it won't overwrite this. Unarchived rows are listed and skipped.
 *
 * Dry run by default. --apply writes, after saving the old values to
 * scripts/backups/session-statuses-<year>-<timestamp>.json.
 *
 *   npx tsx scripts/cleanup-session-statuses.ts --year 2025 [--org-bills] [--apply]
 */
import fs from 'fs';
import path from 'path';
import { db } from '@/db/kysely/client';
import { recomputeDerivedStatus } from '@/db/queries/derived-status';
import { deriveBillStatus } from '@/lib/bills/derived-status';
import { isEnacted } from '@/lib/bills/dead-bill';
import { finalStatusFromLines, hasVetoAndAct } from '@/lib/bills/status-lines';
import type { BillStatus } from '@/db/types';

function parseArgs(argv: string[]) {
  const apply = argv.includes('--apply');
  const orgBills = argv.includes('--org-bills');
  const i = argv.indexOf('--year');
  const year = i >= 0 ? Number(argv[i + 1]) : NaN;
  if (!Number.isInteger(year)) {
    throw new Error('Usage: tsx scripts/cleanup-session-statuses.ts --year <session-year> [--org-bills] [--apply]');
  }
  return { apply, orgBills, year };
}

interface Plan {
  id: string;
  bill_number: string | null;
  final: BillStatus;
  before: {
    ai_status: BillStatus | null;
    bill_status: BillStatus | null;
    dead: boolean;
    current_committee: string[] | null;
    org_bills: { tenant_id: string; bill_status: BillStatus }[];
  };
  predictedBillStatus: BillStatus | null;
  /** The new dead flag, or null to leave it as it is. */
  setDead: boolean | null;
}

async function main() {
  const { apply, orgBills, year } = parseArgs(process.argv.slice(2));
  console.log(
    `Session status cleanup — ${year}${orgBills ? ', including org statuses' : ''}${apply ? '' : ' [DRY RUN]'}\n`,
  );

  const bills = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'archived', 'ai_status', 'bill_status', 'dead', 'current_committee'])
    .where('year', '=', year)
    .orderBy('bill_number')
    .execute();

  const plans: Plan[] = [];
  const unarchived: string[] = [];
  const vetoAndAct: string[] = [];
  let noOutcome = 0;
  let orgRowsDiffering = 0;

  for (const bill of bills) {
    const lines = await db
      .selectFrom('status_updates')
      .select('statustext')
      .where('bill_id', '=', bill.id)
      .execute();

    const final = finalStatusFromLines(lines);
    if (!final) {
      noOutcome++;
      continue;
    }
    if (hasVetoAndAct(lines)) vetoAndAct.push(`${bill.bill_number} → ${final}`);

    const orgRows = await db
      .selectFrom('org_bills')
      .select(['tenant_id', 'bill_status'])
      .where('bill_id', '=', bill.id)
      .execute();
    const differing = orgRows.filter((r) => r.bill_status !== final);
    orgRowsDiffering += differing.length;

    const wantDead = isEnacted(final) ? false : final === 'transmittedGovernor' ? true : null;
    const setDead = wantDead !== null && wantDead !== bill.dead ? wantDead : null;
    const predicted = deriveBillStatus(
      final,
      (orgBills ? orgRows.map(() => final) : orgRows.map((r) => r.bill_status)) as BillStatus[],
    );
    const changes =
      bill.ai_status !== final ||
      bill.bill_status !== predicted ||
      setDead !== null ||
      (orgBills && differing.length > 0);
    if (!changes) continue;

    if (!bill.archived) {
      unarchived.push(`${bill.bill_number} (would be ${final})`);
      continue;
    }

    plans.push({
      id: bill.id,
      bill_number: bill.bill_number,
      final,
      before: {
        ai_status: bill.ai_status,
        bill_status: bill.bill_status,
        dead: bill.dead,
        current_committee: bill.current_committee,
        org_bills: orgRows as Plan['before']['org_bills'],
      },
      predictedBillStatus: predicted,
      setDead,
    });
    console.log(
      `  ${bill.bill_number}: bill_status ${bill.bill_status} → ${predicted}` +
        ` (ai_status ${bill.ai_status} → ${final})` +
        (setDead !== null ? `, dead → ${setDead}` : '') +
        (differing.length ? `, ${differing.length} org status(es) ${orgBills ? 'updated' : 'differ, left as is'}` : ''),
    );
  }

  if (apply && plans.length > 0) {
    const dir = path.join(__dirname, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `session-statuses-${year}-${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify(plans, null, 2));
    console.log(`\nBackup of old values: ${file}`);

    for (const plan of plans) {
      await db.updateTable('bills').set({ ai_status: plan.final }).where('id', '=', plan.id).execute();
      if (orgBills) {
        await db
          .updateTable('org_bills')
          .set({ bill_status: plan.final, updated_at: new Date() })
          .where('bill_id', '=', plan.id)
          .execute();
      }
      if (plan.setDead !== null) {
        await db.updateTable('bills').set({ dead: plan.setDead }).where('id', '=', plan.id).execute();
      }
      // Writes bills.bill_status and refreshes current_committee (which reads dead).
      await recomputeDerivedStatus(plan.id);
    }
  }

  console.log(`\n=== Summary (${bills.length} bills in ${year}) ===`);
  console.log(`To change:                     ${plans.length}${apply ? ' (written)' : ' (dry run, nothing written)'}`);
  console.log(`  of which dead → false:       ${plans.filter((p) => p.setDead === false).length}`);
  console.log(`  of which dead → true:        ${plans.filter((p) => p.setDead === true).length}`);
  console.log(`No governor-stage line:        ${noOutcome}`);
  console.log(`Org statuses differing:        ${orgRowsDiffering}${orgBills ? '' : ' (pass --org-bills to update them)'}`);
  if (vetoAndAct.length) {
    console.log(`\nBoth a veto line and an Act line (likely veto overrides; check by hand):`);
    for (const v of vetoAndAct) console.log(`  ${v}`);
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
