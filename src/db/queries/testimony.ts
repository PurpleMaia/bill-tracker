import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { db } from '@/db/kysely/client';
import { saveBillPosition } from '@/db/queries/bill-positions';
import { tiptapExcerpt } from '@/lib/testimony/tiptap-text';
import { SCHEDULED_STATUSES } from '@/lib/testimony/testimony-eligibility';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { testimonyCommittee } from '@/lib/testimony/writer-hearing';
import { toPosition } from '@/lib/testimony/positions';
import { ApiError } from '@/lib/core/errors';
import { fullNameOrUsername } from '@/lib/auth/profile';
import { testimonyAccess, type TestimonyOrgContext } from '@/lib/testimony/testimony-access';
import { decryptContent, encryptContent, loadTestimonyKey } from '@/lib/testimony/testimony-crypto';
import {
  coversRound,
  currentTestimonyRound,
  isCurrentRoundTestimony,
  roundLabel,
  sameRound,
  canDraftTestimonyNow,
  testimonyDraftBlockedReason,
  type TestimonyChamber,
  type TestimonyRound,
} from '@/lib/testimony/testimony-round';
import type {
  TestimonyBillOption,
  TestimonyCreateInput,
  TestimonyDraft,
  TestimonyDraftInput,
  TestimonyUpdateInput,
  TestimonyListItem,
  TestimonyProspect,
  TestimonyStatus,
  TeamTestimonyStatus,
} from '@/types/testimony';

// ---- Encryption at rest: every testimony body is stored encrypted, drafts
// and submitted alike (see lib/testimony/testimony-crypto). ----

let cachedKey: Buffer | null | undefined;
function testimonyKey(): Buffer | null {
  if (cachedKey === undefined) cachedKey = loadTestimonyKey();
  return cachedKey;
}

/** `content_json` to store: encrypted when a key is configured. */
function sealContent(content: unknown, testimonyId: string): string {
  const key = testimonyKey();
  return JSON.stringify(key ? encryptContent(content ?? {}, key, testimonyId) : (content ?? {}));
}

/** A row's plaintext body, decrypting it if encrypted. Throws if it cannot be decrypted. */
function openContent(row: { id: string; content_json: unknown }): unknown {
  return decryptContent(row.content_json, testimonyKey(), row.id);
}

const DRAFT_COLUMNS = [
  't.id',
  't.bill_id',
  't.user_id',
  't.tenant_id',
  't.chamber',
  't.committee',
  't.author_name',
  't.organization',
  't.position',
  't.content_json',
  't.updated_at',
  't.submitted_at',
  'u.first_name',
  'u.last_name',
  'u.username',
  'org.name as org_name',
] as const;

/** Testimonies joined to their author, selecting what toDraft needs. */
function draftQuery() {
  return db
    .selectFrom('testimonies as t')
    .innerJoin('user as u', 'u.id', 't.user_id')
    .leftJoin('tenants as org', 'org.id', 't.tenant_id')
    .select(DRAFT_COLUMNS);
}

type DraftRow = Awaited<ReturnType<ReturnType<typeof draftQuery>['execute']>>[number];

function toChamber(value: string | null): TestimonyChamber | null {
  return value === 'house' || value === 'senate' || value === 'conference' ? value : null;
}

function toRound(row: { chamber: string | null; committee: string | null }): TestimonyRound {
  return { chamber: toChamber(row.chamber), committee: row.committee };
}

function writerName(row: { first_name: string | null; last_name: string | null; username: string }): string {
  return fullNameOrUsername({ firstName: row.first_name, lastName: row.last_name, username: row.username });
}

/** Author, and what the viewer may do with the row (see testimonyAccess). */
function ownership(
  row: { user_id: string; tenant_id: string | null; first_name: string | null; last_name: string | null; username: string },
  viewerId: string,
  org?: TestimonyOrgContext,
) {
  const access = testimonyAccess({
    viewerId,
    ownerId: row.user_id,
    rowTenantId: row.tenant_id,
    viewerTenantId: org?.tenantId,
    viewerOrgRole: org?.orgRole,
  });
  return { access, writtenBy: writerName(row), mine: row.user_id === viewerId, canEdit: access.edit };
}

function toDraft(row: DraftRow, viewerId: string, org?: TestimonyOrgContext): TestimonyDraft {
  const round = toRound(row);
  const { writtenBy, mine, canEdit } = ownership(row, viewerId, org);
  return {
    id: row.id,
    billId: row.bill_id,
    chamber: round.chamber,
    committee: round.committee,
    label: roundLabel(round),
    authorName: row.author_name,
    organization: row.organization,
    position: toPosition(row.position),
    contentJson: openContent(row),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : null,
    writtenBy,
    mine,
    canEdit,
    sharedWith: row.org_name,
  };
}

const NOT_FOUND = () => new ApiError('NOT_FOUND', 404, 'Testimony not found');

/**
 * A testimony by id, or null if it doesn't exist or the caller may not read
 * it: their own, or — with `org` (membership already checked) — one written
 * for that org by a teammate.
 */
export async function getTestimonyById(
  userId: string,
  testimonyId: string,
  org?: TestimonyOrgContext,
): Promise<TestimonyDraft | null> {
  const row = await draftQuery().where('t.id', '=', testimonyId).executeTakeFirst();
  if (!row || !ownership(row, userId, org).access.read) return null;
  return toDraft(row, userId, org);
}

/** All of the user's testimonies for a bill (one per hearing round), newest edit first. */
export async function listBillTestimonies(userId: string, billId: string): Promise<TestimonyDraft[]> {
  const rows = await draftQuery()
    .where('t.user_id', '=', userId)
    .where('t.bill_id', '=', billId)
    .orderBy('t.updated_at', 'desc')
    .orderBy('t.id', 'desc')
    .execute();
  return rows.map((row) => toDraft(row, userId));
}

/** Reloads a row the caller just wrote, with its author joined. */
async function reload(userId: string, testimonyId: string, org?: TestimonyOrgContext): Promise<TestimonyDraft> {
  const draft = await getTestimonyById(userId, testimonyId, org);
  if (!draft) throw NOT_FOUND();
  return draft;
}

/** The hearing round a bill is in right now, read from the DB. Throws 404 for an unknown bill. */
async function billCurrentRound(billId: string): Promise<TestimonyRound> {
  const bill = await db
    .selectFrom('bills')
    .select(['bill_number', 'bill_status', 'current_committee', 'committee_assignment', 'dead'])
    .where('id', '=', billId)
    .executeTakeFirst();
  if (!bill) throw new ApiError('NOT_FOUND', 404, 'Bill not found');
  const updates = await db
    .selectFrom('status_updates')
    .select('statustext')
    .where('bill_id', '=', billId)
    .execute();
  return currentTestimonyRound({
    billNumber: bill.bill_number ?? '',
    billStatus: bill.bill_status,
    currentCommittee: bill.current_committee,
    committeeAssignment: bill.committee_assignment,
    updates,
    dead: bill.dead,
  });
}

async function findRoundTestimony(
  userId: string,
  billId: string,
  round: TestimonyRound,
): Promise<TestimonyDraft | null> {
  const all = await listBillTestimonies(userId, billId);
  return all.find((t) => sameRound(t, round)) ?? null;
}

/**
 * The org one of the user's testimonies is shared with, for a copy to keep.
 * Null when it is private, or they have since left that org.
 */
async function orgToKeep(userId: string, testimonyId: string): Promise<string | null> {
  const row = await db
    .selectFrom('testimonies as t')
    .innerJoin('members as m', (join) =>
      join.onRef('m.tenant_id', '=', 't.tenant_id').onRef('m.user_id', '=', 't.user_id'),
    )
    .select('t.tenant_id')
    .where('t.id', '=', testimonyId)
    .where('t.user_id', '=', userId)
    .executeTakeFirst();
  return row?.tenant_id ?? null;
}

/**
 * Starts the user's testimony for the bill's current hearing round, or returns
 * the existing one for that round. Copies header + body from `copyFromId` when
 * it is one of the user's own testimonies; the copy keeps that one's org, so a
 * private testimony stays private. A concurrent create for the same
 * round (two tabs) hits the unique index and resolves to the winner's row.
 */
export async function createTestimonyForCurrentRound(
  userId: string,
  input: TestimonyCreateInput,
): Promise<TestimonyDraft> {
  const round = await billCurrentRound(input.billId);
  const existing = await findRoundTestimony(userId, input.billId, round);
  if (existing) return existing;

  const source = input.copyFromId ? await getTestimonyById(userId, input.copyFromId) : null;
  const tenantId = source ? await orgToKeep(userId, source.id) : (input.tenantId ?? null);
  const now = new Date();
  // Id chosen here so the encrypted body can be bound to it.
  const id = randomUUID();
  try {
    const row = await db
      .insertInto('testimonies')
      .values({
        id,
        user_id: userId,
        bill_id: input.billId,
        tenant_id: tenantId,
        chamber: round.chamber,
        committee: round.committee,
        author_name: source?.authorName ?? input.authorName ?? '',
        organization: source?.organization ?? '',
        position: source?.position ?? null,
        content_json: sealContent(source?.contentJson ?? {}, id),
        created_at: now,
        updated_at: now,
        // Explicit null so a new testimony is not marked submitted by the column's DEFAULT now().
        submitted_at: null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return reload(userId, row.id);
  } catch (error: any) {
    if (error?.code !== '23505') throw error;
    const winner = await findRoundTestimony(userId, input.billId, round);
    if (!winner) throw error;
    return winner;
  }
}

/**
 * Saves header + body of a testimony: the caller's own, or — for an
 * admin of `org` — a teammate's testimony written for that org. Who it is
 * shared with never changes here; see shareTestimony. Throws 409 once it is marked submitted,
 * 404 otherwise.
 */
export async function updateTestimony(
  userId: string,
  testimonyId: string,
  input: TestimonyUpdateInput,
  org?: TestimonyOrgContext,
): Promise<TestimonyDraft> {
  const fields = {
    author_name: input.authorName,
    organization: input.organization,
    position: toPosition(input.position),
    content_json: sealContent(input.contentJson ?? {}, testimonyId),
    updated_at: new Date(),
  };
  // A submitted testimony is the record of what was sent: it must go back to
  // drafts before it can change (a late autosave from another tab included).
  const before = await db
    .selectFrom('testimonies')
    .select(['bill_id', 'position'])
    .where('id', '=', testimonyId)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  const own = await db
    .updateTable('testimonies')
    .set(fields)
    .where('id', '=', testimonyId)
    .where('user_id', '=', userId)
    .where('submitted_at', 'is', null)
    .returning('id')
    .executeTakeFirst();
  if (!own) {
    const current = await getTestimonyById(userId, testimonyId, org);
    if (current?.canEdit && current.submittedAt) {
      throw new ApiError('TESTIMONY_SUBMITTED', 409, 'This testimony is marked as submitted. Move it back to drafts to change it.');
    }
    if (org?.orgRole !== 'admin') throw NOT_FOUND();
    const teammate = await db
      .updateTable('testimonies')
      .set(fields)
      .where('id', '=', testimonyId)
      .where('tenant_id', '=', org.tenantId)
      .where('submitted_at', 'is', null)
      .returning('id')
      .executeTakeFirst();
    if (!teammate) throw NOT_FOUND();
  }
  // Choosing a side here is saying where they stand on the bill. Only a change
  // counts, so saving an old draft never undoes a newer answer.
  if (own && before && fields.position && fields.position !== before.position) {
    await saveBillPosition(userId, before.bill_id, fields.position);
  }
  return reload(userId, testimonyId, org);
}

/**
 * Marks a testimony as submitted, or moves it back to drafts: the caller's own,
 * or — for an admin of `org` — a teammate's testimony written for that org.
 * Throws 404 otherwise.
 */
export async function markTestimonySubmittedById(
  userId: string,
  testimonyId: string,
  org?: TestimonyOrgContext,
  submitted = true,
): Promise<TestimonyDraft> {
  const now = new Date();
  const row = await db
    .updateTable('testimonies')
    .set({ submitted_at: submitted ? now : null, updated_at: now })
    .where('id', '=', testimonyId)
    .where((eb) =>
      org?.orgRole === 'admin'
        ? eb.or([eb('user_id', '=', userId), eb('tenant_id', '=', org.tenantId)])
        : eb('user_id', '=', userId),
    )
    // What was sent took a position; one without can't have been.
    .$if(submitted, (qb) => qb.where('position', 'is not', null))
    .returning('id')
    .executeTakeFirst();
  if (!row) {
    if (submitted && (await reload(userId, testimonyId, org)).position === null) {
      throw new ApiError('POSITION_REQUIRED', 409, 'Choose where you stand before marking this as submitted.');
    }
    throw NOT_FOUND();
  }
  return reload(userId, testimonyId, org);
}

/**
 * Shares the user's own private testimony with an org (their membership is
 * already checked). Never moves one that another org already has.
 */
export async function shareTestimony(userId: string, testimonyId: string, tenantId: string): Promise<TestimonyDraft> {
  const row = await db
    .updateTable('testimonies')
    .set({ tenant_id: tenantId })
    .where('id', '=', testimonyId)
    .where('user_id', '=', userId)
    .where((eb) => eb.or([eb('tenant_id', 'is', null), eb('tenant_id', '=', tenantId)]))
    .returning('id')
    .executeTakeFirst();
  if (!row) throw NOT_FOUND();
  return reload(userId, testimonyId);
}

/** Deletes one of the user's testimonies (no-op if it doesn't exist or isn't theirs). */
export async function deleteTestimonyById(userId: string, testimonyId: string): Promise<void> {
  await db
    .deleteFrom('testimonies')
    .where('id', '=', testimonyId)
    .where('user_id', '=', userId)
    .execute();
}

// ---- Legacy bill-keyed operations (old routes/actions). They act on the
// user's most recently edited testimony for the bill. ----

/** The user's most recently edited testimony for a bill, or null if none exists yet. */
export async function getTestimonyDraft(
  userId: string,
  billId: string,
): Promise<TestimonyDraft | null> {
  const [newest] = await listBillTestimonies(userId, billId);
  return newest ?? null;
}

/** Saves into the newest testimony for the bill, starting one for the current round if none exists. */
export async function upsertTestimonyDraft(
  userId: string,
  input: TestimonyDraftInput,
): Promise<TestimonyDraft> {
  const target =
    (await getTestimonyDraft(userId, input.billId)) ??
    (await createTestimonyForCurrentRound(userId, { billId: input.billId, tenantId: input.tenantId }));
  return updateTestimony(userId, target.id, {
    tenantId: input.tenantId,
    authorName: input.authorName,
    organization: input.organization,
    position: input.position,
    contentJson: input.contentJson,
  });
}

/** Marks the newest testimony for the bill as submitted (starting one if none exists). */
export async function markTestimonySubmitted(
  userId: string,
  billId: string,
): Promise<TestimonyDraft> {
  const target =
    (await getTestimonyDraft(userId, billId)) ??
    (await createTestimonyForCurrentRound(userId, { billId }));
  return markTestimonySubmittedById(userId, target.id);
}

/**
 * Deletes the user's newest testimony for a bill (no-op if none exist), like
 * the other legacy bill-keyed operations — never the earlier rounds.
 */
export async function deleteTestimony(userId: string, billId: string): Promise<void> {
  const newest = await getTestimonyDraft(userId, billId);
  if (newest) await deleteTestimonyById(userId, newest.id);
}

/** Latest scraped status update per bill, for hearing-datetime parsing. */
async function latestStatusTextByBillId(billIds: string[]): Promise<Record<string, string>> {
  if (billIds.length === 0) return {};
  // DISTINCT ON returns exactly one row per bill; id DESC breaks ties
  // deterministically when several updates share the most recent date.
  const updates = await db
    .selectFrom('status_updates as su')
    .distinctOn('su.bill_id')
    .select(['su.bill_id', 'su.statustext'])
    .where('su.bill_id', 'in', billIds)
    .orderBy('su.bill_id')
    .orderBy(sql`cast(su.date as date)`, 'desc')
    .orderBy('su.id', 'desc')
    .execute();
  const latestByBillId: Record<string, string> = {};
  for (const update of updates) {
    latestByBillId[update.bill_id] = update.statustext;
  }
  return latestByBillId;
}

interface RoundBillRow {
  id: string;
  bill_number: string | null;
  bill_status: string | null;
  current_committee: string[] | null;
  committee_assignment: string | null;
  dead: boolean;
}

/**
 * For each bill: its current hearing round, and whether the user's testimonies
 * already cover it (see coversRound). Two queries for the whole set.
 */
/** Each bill's current hearing round. One status_updates query for the whole set. */
async function currentRoundsForBills(bills: RoundBillRow[]): Promise<Map<string, TestimonyRound>> {
  const rounds = new Map<string, TestimonyRound>();
  if (bills.length === 0) return rounds;
  const updates = await db
    .selectFrom('status_updates')
    .select(['bill_id', 'statustext'])
    .where('bill_id', 'in', bills.map((b) => b.id))
    .execute();

  const updatesByBill = new Map<string, { statustext: string }[]>();
  for (const u of updates) {
    const list = updatesByBill.get(u.bill_id) ?? [];
    list.push(u);
    updatesByBill.set(u.bill_id, list);
  }

  for (const bill of bills) {
    rounds.set(
      bill.id,
      currentTestimonyRound({
        billNumber: bill.bill_number ?? '',
        billStatus: bill.bill_status,
        currentCommittee: bill.current_committee,
        committeeAssignment: bill.committee_assignment,
        updates: updatesByBill.get(bill.id) ?? [],
        dead: bill.dead,
      }),
    );
  }
  return rounds;
}

async function currentRoundCoverage(
  userId: string,
  bills: RoundBillRow[],
): Promise<Map<string, { round: TestimonyRound; covered: boolean }>> {
  const result = new Map<string, { round: TestimonyRound; covered: boolean }>();
  if (bills.length === 0) return result;
  const [rounds, written] = await Promise.all([
    currentRoundsForBills(bills),
    db
      .selectFrom('testimonies')
      .select(['bill_id', 'chamber', 'committee'])
      .where('user_id', '=', userId)
      .where('bill_id', 'in', bills.map((b) => b.id))
      .execute(),
  ]);

  for (const bill of bills) {
    const round = rounds.get(bill.id)!;
    const mine = written.filter((t) => t.bill_id === bill.id).map(toRound);
    result.set(bill.id, { round, covered: coversRound(mine, round) });
  }
  return result;
}

/**
 * Tracked bills still open to public testimony where the user has no
 * testimony for the bill's CURRENT hearing round — the "can write testimony"
 * list, whether or not a hearing is scheduled yet (`scheduled` says which). A
 * bill the user testified on in the House comes back once it is heard in the
 * Senate. Dead and archived bills excluded.
 */
export async function listTestimonyProspects(userId: string): Promise<TestimonyProspect[]> {
  const rows = await db
    .selectFrom('user_bills as ub')
    .innerJoin('bills as b', 'b.id', 'ub.bill_id')
    .select([
      'b.id',
      'b.bill_number',
      'b.bill_title',
      'b.nickname',
      'b.description',
      'b.bill_url',
      'b.year',
      'b.bill_status',
      'b.committee_assignment',
      'b.current_committee',
      'b.dead',
    ])
    .distinct()
    .where('ub.user_id', '=', userId)
    .where('b.dead', '=', false)
    .where('b.archived', '=', false)
    .execute();

  if (rows.length === 0) return [];

  // Same can-draft rule as the bill dialog and the picker (open now, or waiting
  // on its next committee's hearing) — e.g.
  // conferenceScheduled is a "scheduled" status but takes no public testimony.
  const latestByBillId = await latestStatusTextByBillId(rows.map((r) => r.id));
  const now = new Date();
  const open = rows.filter((row) =>
    canDraftTestimonyNow({
      dead: row.dead,
      billStatus: row.bill_status ?? 'unassigned',
      committeeAssignment: row.committee_assignment,
      latestStatusText: latestByBillId[row.id] ?? null,
      deadlines: deadlinesForYear(row.year),
      year: row.year,
      now,
    }),
  );
  if (open.length === 0) return [];

  const coverage = await currentRoundCoverage(userId, open);
  const scheduled = new Set<string>(SCHEDULED_STATUSES);

  return open
    .filter((row) => !coverage.get(row.id)?.covered)
    .map((row) => ({
      billId: row.id,
      billNumber: row.bill_number ?? '',
      billTitle: row.bill_title,
      nickname: row.nickname,
      description: row.description,
      billUrl: row.bill_url,
      year: row.year,
      billStatus: row.bill_status ?? 'unassigned',
      committeeAssignment: row.committee_assignment,
      latestStatusText: latestByBillId[row.id] ?? null,
      // An open bill in a scheduled status has its hearing still ahead.
      scheduled: row.bill_status !== null && scheduled.has(row.bill_status),
    }));
}

/** A list card's excerpt. A body that won't decrypt shows blank rather than failing the whole list. */
function listExcerpt(row: { id: string; content_json: unknown }): string {
  try {
    return tiptapExcerpt(openContent(row));
  } catch (error) {
    console.error('Testimony body could not be decrypted', row.id, error);
    return '';
  }
}

/** Testimonies with bill context: the caller's own, or their teammates' for an org. */
async function listTestimonyItems(
  userId: string,
  scope: { mineOnly: true } | { team: TestimonyOrgContext },
): Promise<TestimonyListItem[]> {
  const org = 'team' in scope ? scope.team : undefined;
  const base = db
    .selectFrom('testimonies as t')
    .innerJoin('bills as b', 'b.id', 't.bill_id')
    .innerJoin('user as u', 'u.id', 't.user_id')
    .select([
      't.user_id',
      't.tenant_id',
      'u.first_name',
      'u.last_name',
      'u.username',
      't.id',
      't.bill_id',
      't.chamber',
      't.committee',
      't.position',
      't.author_name',
      't.organization',
      't.content_json',
      't.updated_at',
      't.submitted_at',
      'b.bill_number',
      'b.bill_title',
      'b.nickname',
      'b.bill_url',
      'b.year',
      'b.bill_status',
      'b.committee_assignment',
      'b.current_committee',
      'b.dead',
    ]);
  const scoped = org
    ? base.where('t.tenant_id', '=', org.tenantId).where('t.user_id', '!=', userId)
    : base.where('t.user_id', '=', userId);
  const rows = await scoped
    .orderBy(sql`t.submitted_at IS NULL`, 'desc')
    .orderBy(sql`coalesce(t.submitted_at, t.updated_at)`, 'desc')
    .orderBy('t.id', 'desc')
    .execute();

  if (rows.length === 0) return [];

  const bills = new Map<string, RoundBillRow>();
  for (const row of rows) {
    bills.set(row.bill_id, {
      id: row.bill_id,
      bill_number: row.bill_number,
      bill_status: row.bill_status,
      current_committee: row.current_committee,
      committee_assignment: row.committee_assignment,
      dead: row.dead,
    });
  }
  const [latestByBillId, currentRounds] = await Promise.all([
    latestStatusTextByBillId(Array.from(bills.keys())),
    currentRoundsForBills(Array.from(bills.values())),
  ]);

  return rows.map((row) => {
    const round = toRound(row);
    const current = currentRounds.get(row.bill_id)!;
    const { writtenBy, mine, canEdit } = ownership(row, userId, org);
    return {
      id: row.id,
      billId: row.bill_id,
      chamber: round.chamber,
      committee: round.committee,
      label: roundLabel(round),
      billNumber: row.bill_number ?? '',
      billTitle: row.bill_title,
      nickname: row.nickname,
      billUrl: row.bill_url,
      year: row.year,
      billStatus: row.bill_status ?? 'unassigned',
      committeeAssignment: row.committee_assignment,
      dead: row.dead,
      position: toPosition(row.position),
      authorName: row.author_name,
      organization: row.organization,
      excerpt: listExcerpt(row),
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
      submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : null,
      latestStatusText: latestByBillId[row.bill_id] ?? null,
      isCurrentRound: isCurrentRoundTestimony(round, current),
      currentRoundLabel: roundLabel(current),
      authorId: row.user_id,
      writtenBy,
      mine,
      canEdit,
    };
  });
}

/**
 * All of the user's testimonies with the bill context the Testimonies page
 * needs — drafts first (newest edit first), then submitted (newest first).
 */
export async function listUserTestimonies(userId: string): Promise<TestimonyListItem[]> {
  return listTestimonyItems(userId, { mineOnly: true });
}

/**
 * Testimonies teammates wrote for the org (not the caller's own), same order
 * and shape as listUserTestimonies. `org` must come from a membership check.
 */
export async function listTeamTestimonies(
  userId: string,
  org: TestimonyOrgContext,
): Promise<TestimonyListItem[]> {
  return listTestimonyItems(userId, { team: org });
}

/**
 * Of these testimonies, the ones written for their bill's current hearing. One
 * sent to the House says nothing about the Senate hearing that comes after it.
 */
async function forCurrentRound<T extends { bill_id: string; user_id: string; chamber: string | null; committee: string | null }>(
  rows: T[],
): Promise<T[]> {
  if (rows.length === 0) return [];
  const bills = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'bill_status', 'current_committee', 'committee_assignment', 'dead'])
    .where('id', 'in', [...new Set(rows.map((row) => row.bill_id))])
    .execute();
  const rounds = await currentRoundsForBills(bills);
  return rows.filter((row) => {
    const round = rounds.get(row.bill_id);
    if (!round) return false;
    if (sameRound(toRound(row), round)) return true;
    // Written before rounds existed: counts only while it is all that person has.
    return coversRound(rows.filter((r) => r.bill_id === row.bill_id && r.user_id === row.user_id).map(toRound), round)
      && isCurrentRoundTestimony(toRound(row), round);
  });
}

/**
 * Per bill, which teammates (not the caller) wrote testimony for the org for
 * its current hearing, and whether each has submitted it. `tenantId` must come from a
 * membership check.
 */
export async function getTeamTestimonyStatuses(
  userId: string,
  tenantId: string,
): Promise<TeamTestimonyStatus[]> {
  const written = await db
    .selectFrom('testimonies as t')
    .innerJoin('user as u', 'u.id', 't.user_id')
    .select(['t.bill_id', 't.user_id', 't.chamber', 't.committee', 't.submitted_at', 'u.first_name', 'u.last_name', 'u.username'])
    .where('t.tenant_id', '=', tenantId)
    .where('t.user_id', '!=', userId)
    .execute();
  const rows = await forCurrentRound(written);

  // bill -> writer -> { name, all submitted }
  const byBill = new Map<string, Map<string, { name: string; submitted: boolean }>>();
  for (const row of rows) {
    const writers = byBill.get(row.bill_id) ?? new Map();
    const prev = writers.get(row.user_id);
    writers.set(row.user_id, {
      name: writerName(row),
      submitted: (prev?.submitted ?? true) && row.submitted_at !== null,
    });
    byBill.set(row.bill_id, writers);
  }
  return Array.from(byBill, ([billId, writers]) => {
    const list = Array.from(writers.values()).sort((a, b) => a.name.localeCompare(b.name));
    return {
      billId,
      submittedBy: list.filter((w) => w.submitted).map((w) => w.name),
      draftingBy: list.filter((w) => !w.submitted).map((w) => w.name),
    };
  });
}

/**
 * Per-bill testimony progress for the user — for each bill with testimony
 * written for its current hearing round.
 */
export async function getTestimonyStatuses(userId: string): Promise<TestimonyStatus[]> {
  const written = await db
    .selectFrom('testimonies')
    .select(['bill_id', 'user_id', 'chamber', 'committee', 'submitted_at'])
    .where('user_id', '=', userId)
    .execute();
  const rows = await forCurrentRound(written);

  const submittedByBill = new Map<string, boolean>();
  for (const row of rows) {
    submittedByBill.set(row.bill_id, (submittedByBill.get(row.bill_id) ?? true) && row.submitted_at !== null);
  }
  return Array.from(submittedByBill, ([billId, submitted]) => ({ billId, submitted }));
}

/**
 * Of the given billIds, which have at least one testimony submitted by anyone
 * in this org. The org-level "testified" signal for Active Boards (distinct
 * from the per-user getTestimonyStatuses). Drafts don't count.
 */
export async function getOrgTestimonyBillIds(
  tenantId: string,
  billIds: string[],
): Promise<string[]> {
  if (billIds.length === 0) return [];
  const rows = await db
    .selectFrom('testimonies')
    .select('bill_id')
    .distinct()
    .where('tenant_id', '=', tenantId)
    .where('bill_id', 'in', billIds)
    .where('submitted_at', 'is not', null)
    .execute();
  return rows.map((r) => r.bill_id);
}

/**
 * Every bill the user follows (not failed or archived) for the "New
 * testimony" picker, whether or not public testimony is open: open bills with
 * a hearing scheduled first, then other open bills, then closed ones (each
 * with its closedReason), by bill number within each.
 */
export async function listTestimonyBillOptions(userId: string): Promise<TestimonyBillOption[]> {
  const rows = await db
    .selectFrom('user_bills as ub')
    .innerJoin('bills as b', 'b.id', 'ub.bill_id')
    .select([
      'b.id',
      'b.bill_number',
      'b.bill_title',
      'b.nickname',
      'b.year',
      'b.bill_status',
      'b.committee_assignment',
      'b.current_committee',
      'b.dead',
    ])
    .distinct()
    .where('ub.user_id', '=', userId)
    .where('b.dead', '=', false)
    .where('b.archived', '=', false)
    .execute();

  // Closed bills stay listed (marked) so a user can still draft for any bill
  // they follow; the reason uses the bill dialog's rule (testimonyDraftBlockedReason).
  const latestByBillId = await latestStatusTextByBillId(rows.map((r) => r.id));
  const now = new Date();
  const coverage = await currentRoundCoverage(userId, rows);
  const scheduled = new Set<string>(SCHEDULED_STATUSES);

  return rows
    .map((row) => {
      const { round, covered } = coverage.get(row.id)!;
      const closedReason = testimonyDraftBlockedReason({
        dead: row.dead,
        billStatus: row.bill_status ?? 'unassigned',
        committeeAssignment: row.committee_assignment,
        latestStatusText: latestByBillId[row.id] ?? null,
        deadlines: deadlinesForYear(row.year),
        year: row.year,
        now,
      });
      return {
        billId: row.id,
        billNumber: row.bill_number ?? '',
        billTitle: row.bill_title,
        nickname: row.nickname,
        billStatus: row.bill_status ?? 'unassigned',
        committee: testimonyCommittee({
          billStatus: row.bill_status ?? 'unassigned',
          latestStatusText: latestByBillId[row.id] ?? null,
          currentRound: round,
          testimonyRound: null,
        }),
        latestStatusText: latestByBillId[row.id] ?? null,
        // A scheduled status on an open bill means its hearing is still ahead.
        scheduled: closedReason === null && row.bill_status !== null && scheduled.has(row.bill_status),
        written: covered,
        closedReason,
      };
    })
    .sort(
      (a, b) =>
        Number(a.closedReason !== null) - Number(b.closedReason !== null) ||
        Number(b.scheduled) - Number(a.scheduled) ||
        a.billNumber.localeCompare(b.billNumber, undefined, { numeric: true }),
    );
}
