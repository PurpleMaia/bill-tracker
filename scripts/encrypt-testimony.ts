/**
 * Encrypts the bodies of existing testimonies, drafts and submitted alike,
 * that are still stored in plaintext. New and edited testimony is encrypted
 * on save; this covers rows written before that. Idempotent: already-encrypted
 * rows are skipped, and a row edited while this runs is left alone (the app's
 * own save encrypts it).
 *
 * Needs TESTIMONY_ENCRYPTION_KEY (the same key the app uses) and DATABASE_URL.
 *
 * Run:
 *   npx tsx scripts/encrypt-testimony.ts [--dry-run]
 */
import { db } from '@/db/kysely/client';
import { encryptContent, isEncryptedContent, parseKey } from '@/lib/testimony/testimony-crypto';

const PAGE_SIZE = 500;

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const raw = process.env.TESTIMONY_ENCRYPTION_KEY;
  if (!raw) throw new Error('TESTIMONY_ENCRYPTION_KEY is not set');
  const key = parseKey(raw);
  console.log(`Encrypting testimony${dryRun ? ' [DRY RUN]' : ''}\n`);

  let scanned = 0;
  let encrypted = 0;
  let skippedChanged = 0;
  let lastId: string | null = null;

  for (;;) {
    let q = db
      .selectFrom('testimonies')
      .select(['id', 'content_json', 'updated_at'])
      .orderBy('id')
      .limit(PAGE_SIZE);
    if (lastId) q = q.where('id', '>', lastId);
    const rows = await q.execute();
    if (rows.length === 0) break;
    lastId = rows[rows.length - 1].id;

    for (const row of rows) {
      scanned++;
      if (isEncryptedContent(row.content_json)) continue;
      if (dryRun) {
        encrypted++;
        continue;
      }
      const result = await db
        .updateTable('testimonies')
        .set({ content_json: JSON.stringify(encryptContent(row.content_json, key, row.id)) })
        .where('id', '=', row.id)
        .where('updated_at', '=', row.updated_at)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) === 1) encrypted++;
      else skippedChanged++;
    }
  }

  console.log(`Scanned ${scanned} testimonies.`);
  console.log(`${dryRun ? 'Would encrypt' : 'Encrypted'} ${encrypted}.`);
  if (skippedChanged) console.log(`Skipped ${skippedChanged} changed while running (the app's save encrypts them).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.destroy());
