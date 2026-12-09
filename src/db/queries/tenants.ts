import { db } from '@/db/kysely/client';
import type { Membership, OrgRole, PendingInvite } from '@/types/tenant';
import { Errors } from '@/lib/core/errors';
import { auth } from '@/lib/auth/session';
import { deriveOrgSlug, slugCandidate, isReservedSlug } from '@/lib/tenants/org-slug';

/** How many suffixed slug candidates we try before giving up. */
const MAX_SLUG_ATTEMPTS = 50;

type MutationOptions = { skipAuth?: boolean };

/**
 * Fetches all tenant memberships for a user.
 * Used by the session endpoint to populate the AuthContext.
 */
export async function getUserMemberships(userId: string): Promise<Membership[]> {
  const rows = await db
    .selectFrom('members as m')
    .innerJoin('tenants as t', 'm.tenant_id', 't.id')
    .select([
      't.id as tenantId',
      't.slug',
      't.name',
      'm.org_role as orgRole',
    ])
    .where('m.user_id', '=', userId)
    .execute();

  return rows.map(r => ({
    tenantId: r.tenantId,
    slug: r.slug,
    name: r.name,
    orgRole: r.orgRole as OrgRole,
  }));
}

/**
 * Validates that a user is a member of a tenant.
 * Returns the org role if valid, throws 403 if not.
 */
export async function validateMembership(
  userId: string,
  tenantId: string
): Promise<OrgRole> {
  const row = await db
    .selectFrom('members')
    .select('org_role')
    .where('user_id', '=', userId)
    .where('tenant_id', '=', tenantId)
    .executeTakeFirst();

  if (!row) {
    throw Errors.NOT_A_MEMBER;
  }

  return row.org_role as OrgRole;
}

/**
 * Creates a new tenant. Sysadmin only.
 */
export async function createTenant(
  name: string,
  slug: string,
  brandingConfig?: Record<string, unknown>,
  options?: MutationOptions
): Promise<{ id: string; name: string; slug: string }> {
  if (!options?.skipAuth) {
    const session = await auth();
    if (!session) throw Errors.NO_SESSION_COOKIE;
  }

  const result = await db
    .insertInto('tenants')
    .values({
      name,
      slug,
      branding_config: brandingConfig ? JSON.stringify(brandingConfig) : null,
    })
    .returning(['id', 'name', 'slug'])
    .executeTakeFirst();

  if (!result) {
    throw Errors.INTERNAL_ERROR;
  }

  return { id: result.id, name: result.name, slug: result.slug };
}

/**
 * Adds a user as a member of a tenant.
 */
export async function addMember(
  tenantId: string,
  userId: string,
  orgRole: OrgRole = 'worker',
  options?: MutationOptions
): Promise<void> {
  if (!options?.skipAuth) {
    const session = await auth();
    if (!session) throw Errors.NO_SESSION_COOKIE;
    const callerRole = await validateMembership(session.user.id, tenantId);
    if (callerRole !== 'admin') throw Errors.UNAUTHORIZED;
  }

  await db
    .insertInto('members')
    .values({
      user_id: userId,
      tenant_id: tenantId,
      org_role: orgRole,
    })
    .execute();
}

/**
 * Removes a user from a tenant.
 */
export async function removeMember(
  tenantId: string,
  userId: string,
  options?: MutationOptions
): Promise<void> {
  if (!options?.skipAuth) {
    const session = await auth();
    if (!session) throw Errors.NO_SESSION_COOKIE;
    const callerRole = await validateMembership(session.user.id, tenantId);
    if (callerRole !== 'admin') throw Errors.UNAUTHORIZED;
  }

  await db
    .deleteFrom('members')
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .execute();
}

/**
 * Updates a member's org role.
 */
export async function updateMemberRole(
  tenantId: string,
  userId: string,
  newRole: OrgRole,
  options?: MutationOptions
): Promise<void> {
  if (!options?.skipAuth) {
    const session = await auth();
    if (!session) throw Errors.NO_SESSION_COOKIE;
    const callerRole = await validateMembership(session.user.id, tenantId);
    if (callerRole !== 'admin') throw Errors.UNAUTHORIZED;
  }

  await db
    .updateTable('members')
    .set({ org_role: newRole })
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .execute();
}

/**
 * Fetches all members of a tenant with user details.
 */
export async function getTenantMembers(tenantId: string) {
  return db
    .selectFrom('members as m')
    .innerJoin('user as u', 'm.user_id', 'u.id')
    .select([
      'u.id',
      'u.username',
      'u.email',
      'm.org_role',
      'm.created_at',
    ])
    .where('m.tenant_id', '=', tenantId)
    .orderBy('u.username', 'asc')
    .execute();
}

/**
 * All orgs that opted into public board visibility, with an isFollowing flag
 * for the viewer. Used by the Browse Orgs tab.
 */
/**
 * Every org with a public board. `viewerUserId` is optional: signed-out
 * visitors can browse the list, they just have no follow state, so every
 * `isFollowing` comes back false.
 */
export async function listPublicTenants(viewerUserId: string | null) {
  const rows = await db
    .selectFrom('tenants as t')
    .leftJoin('org_follows as f', (join) =>
      // Joining on a null viewer would match nothing anyway; the explicit
      // `false` keeps the intent obvious and avoids binding a null parameter.
      viewerUserId
        ? join.onRef('f.tenant_id', '=', 't.id').on('f.user_id', '=', viewerUserId)
        : join.on((eb) => eb.val(false)),
    )
    .select((eb) => [
      't.id as tenantId',
      't.name',
      't.slug',
      't.description',
      'f.id as followId',
      // How many users follow this org.
      eb
        .selectFrom('org_follows as fc')
        .whereRef('fc.tenant_id', '=', 't.id')
        .select(eb.fn.countAll<string>().as('c'))
        .as('followerCount'),
      // How many distinct bills anyone in this org tracks (its board size).
      eb
        .selectFrom('user_bills as ub')
        .whereRef('ub.tenant_id', '=', 't.id')
        .select((eb2) => eb2.fn.count<string>('ub.bill_id').distinct().as('c'))
        .as('billCount'),
    ])
    .where('t.public_board', '=', true)
    .orderBy('t.name', 'asc')
    .execute();

  const samples = await getSampleBillsForTenants(rows.map((r) => r.tenantId));

  return rows.map((r) => ({
    tenantId: r.tenantId,
    name: r.name,
    slug: r.slug,
    description: r.description,
    isFollowing: r.followId !== null,
    followerCount: Number(r.followerCount ?? 0),
    billCount: Number(r.billCount ?? 0),
    sampleBills: samples.get(r.tenantId) ?? [],
  }));
}

/**
 * For each given tenant, the 3 most-recently-updated distinct bills anyone in
 * that org tracks. Batched (one query) and keyed by tenant for the Browse card
 * preview. Uses a window function to take the top 3 per tenant.
 *
 * Current-session bills only, unless the org has none: then its archived
 * (past-session) bills fill the preview so the card isn't empty.
 */
async function getSampleBillsForTenants(
  tenantIds: string[],
): Promise<Map<string, { id: string; billNumber: string | null; billTitle: string | null }[]>> {
  const out = new Map<string, { id: string; billNumber: string | null; billTitle: string | null }[]>();
  if (tenantIds.length === 0) return out;

  const ranked = db
    .selectFrom('user_bills as ub')
    .innerJoin('bills as b', 'b.id', 'ub.bill_id')
    .where('ub.tenant_id', 'in', tenantIds)
    .select((eb) => [
      'ub.tenant_id as tenantId',
      'b.id as billId',
      'b.bill_number as billNumber',
      'b.bill_title as billTitle',
      'b.updated_at as updatedAt',
      'b.archived as archived',
      eb.fn
        .agg<number>('row_number')
        .over((ob) =>
          ob
            .partitionBy('ub.tenant_id')
            // DISTINCT bill per tenant: partition also by bill so duplicate
            // adoptions of the same bill don't each consume a slot.
            .partitionBy('b.id')
            .orderBy('b.updated_at', 'desc'),
        )
        .as('dupRank'),
    ])
    .as('r');

  // First collapse to one row per (tenant, bill) via dupRank = 1, then rank
  // those distinct bills per tenant and keep the top 3.
  const rows = await db
    .selectFrom(ranked)
    .where('r.dupRank', '=', 1)
    .select((eb) => [
      'r.tenantId',
      'r.billId',
      'r.billNumber',
      'r.billTitle',
      'r.archived',
      eb.fn
        .agg<number>('row_number')
        // Current-session bills rank ahead of archived ones, so rank 1 is
        // archived only when the org has no current bills at all.
        .over((ob) =>
          ob.partitionBy('r.tenantId').orderBy('r.archived', 'asc').orderBy('r.updatedAt', 'desc'),
        )
        .as('rank'),
    ])
    .execute();

  // Tenants with at least one current-session bill: their archived bills stay out.
  const hasCurrent = new Set(
    rows.filter((r) => r.tenantId !== null && Number(r.rank) === 1 && !r.archived).map((r) => r.tenantId),
  );

  for (const row of rows) {
    // tenant_id is filtered to the non-null tenantIds above; guard for the type.
    if (row.tenantId === null || Number(row.rank) > 3) continue;
    if (row.archived && hasCurrent.has(row.tenantId)) continue;
    const list = out.get(row.tenantId) ?? [];
    list.push({ id: row.billId, billNumber: row.billNumber, billTitle: row.billTitle });
    out.set(row.tenantId, list);
  }
  return out;
}

/**
 * Stats for one org the viewer is a member of, for the "Your Organization" card
 * on the Browse page. Same shape as listPublicTenants, but scoped to a single
 * tenant and NOT gated on public_board — a member of a private org still sees
 * their own stats. Caller must have verified membership.
 */
export async function getMyOrgStats(tenantId: string, viewerUserId: string) {
  const row = await db
    .selectFrom('tenants as t')
    .leftJoin('org_follows as f', (join) =>
      join.onRef('f.tenant_id', '=', 't.id').on('f.user_id', '=', viewerUserId),
    )
    .select((eb) => [
      't.id as tenantId',
      't.name',
      't.slug',
      't.description',
      't.public_board as publicBoard',
      'f.id as followId',
      eb
        .selectFrom('org_follows as fc')
        .whereRef('fc.tenant_id', '=', 't.id')
        .select(eb.fn.countAll<string>().as('c'))
        .as('followerCount'),
      eb
        .selectFrom('user_bills as ub')
        .whereRef('ub.tenant_id', '=', 't.id')
        .select((eb2) => eb2.fn.count<string>('ub.bill_id').distinct().as('c'))
        .as('billCount'),
    ])
    .where('t.id', '=', tenantId)
    .executeTakeFirst();

  if (!row) return null;

  const samples = await getSampleBillsForTenants([tenantId]);

  return {
    tenantId: row.tenantId,
    name: row.name,
    slug: row.slug,
    description: row.description,
    publicBoard: row.publicBoard,
    isFollowing: row.followId !== null,
    followerCount: Number(row.followerCount ?? 0),
    billCount: Number(row.billCount ?? 0),
    sampleBills: samples.get(tenantId) ?? [],
  };
}

/** Returns the org iff it has opted into public visibility, else null. */
export async function getPublicTenant(tenantId: string) {
  const row = await db
    .selectFrom('tenants')
    .select(['id', 'name', 'slug'])
    .where('id', '=', tenantId)
    .where('public_board', '=', true)
    .executeTakeFirst();
  return row ?? null;
}

/**
 * A public org by slug, for its shareable /community/<slug> board. Null when the slug
 * is unknown OR the board is private — callers must not tell the two apart.
 */
export async function getPublicTenantBySlug(slug: string) {
  const row = await db
    .selectFrom('tenants')
    .select(['id', 'name', 'slug', 'description'])
    .where('slug', '=', slug)
    .where('public_board', '=', true)
    .executeTakeFirst();
  return row ?? null;
}

/** Admin write: toggle this org's public board visibility. */
export async function setPublicBoard(tenantId: string, enabled: boolean): Promise<void> {
  await db
    .updateTable('tenants')
    .set({ public_board: enabled })
    .where('id', '=', tenantId)
    .execute();
}

/** Admin write: set this org's public Browse-Orgs description. */
export async function setTenantDescription(tenantId: string, description: string): Promise<void> {
  await db
    .updateTable('tenants')
    .set({ description })
    .where('id', '=', tenantId)
    .execute();
}

/** Admin read: current public board visibility + description for the Org Settings dialog. */
export async function getTenantSettings(
  tenantId: string,
): Promise<{ publicBoard: boolean; description: string }> {
  const row = await db
    .selectFrom('tenants')
    .select(['public_board', 'description'])
    .where('id', '=', tenantId)
    .executeTakeFirst();
  return { publicBoard: row?.public_board ?? false, description: row?.description ?? '' };
}

/** Follow an org (idempotent via UNIQUE(user_id, tenant_id)). */
export async function followOrg(userId: string, tenantId: string): Promise<void> {
  await db
    .insertInto('org_follows')
    .values({ user_id: userId, tenant_id: tenantId })
    .onConflict((oc) => oc.columns(['user_id', 'tenant_id']).doNothing())
    .execute();
}

export async function unfollowOrg(userId: string, tenantId: string): Promise<void> {
  await db
    .deleteFrom('org_follows')
    .where('user_id', '=', userId)
    .where('tenant_id', '=', tenantId)
    .execute();
}

/** Orgs the user follows that are still public, for the board switcher. */
export async function listFollowedTenants(userId: string) {
  const rows = await db
    .selectFrom('org_follows as f')
    .innerJoin('tenants as t', 't.id', 'f.tenant_id')
    .select((eb) => [
      't.id as tenantId',
      't.name',
      't.slug',
      't.description',
      eb
        .selectFrom('org_follows as fc')
        .whereRef('fc.tenant_id', '=', 't.id')
        .select(eb.fn.countAll<string>().as('c'))
        .as('followerCount'),
      eb
        .selectFrom('user_bills as ub')
        .whereRef('ub.tenant_id', '=', 't.id')
        .select((eb2) => eb2.fn.count<string>('ub.bill_id').distinct().as('c'))
        .as('billCount'),
    ])
    .where('f.user_id', '=', userId)
    .where('t.public_board', '=', true)
    .orderBy('t.name', 'asc')
    .execute();

  return rows.map((r) => ({
    tenantId: r.tenantId,
    name: r.name,
    slug: r.slug,
    description: r.description,
    isFollowing: true as const,
    followerCount: Number(r.followerCount ?? 0),
    billCount: Number(r.billCount ?? 0),
    // The switcher dropdown (sole consumer) doesn't render bill previews, so
    // skip the extra sample-bills query here.
    sampleBills: [],
  }));
}

type InviteResult = { ok: true; tenantId: string } | { ok: false; reason: string };

const INVITE_INVALID = 'Invite is invalid, expired, or already used.';

/**
 * Invite emails match case-insensitively: an admin typing "Kai@x.org" invites
 * the account registered as "kai@x.org".
 */
function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
const INVITE_WRONG_EMAIL = 'This invite was issued to a different email address.';

/**
 * Checks that an invite is redeemable by `email` WITHOUT consuming it.
 *
 * Registration runs this before creating the account so a bad invite is
 * rejected up front, while the token itself is only spent by
 * redeemInviteToken once a user exists to receive the membership.
 */
export async function checkInviteToken(token: string, email: string): Promise<InviteResult> {
  const invite = await db
    .selectFrom('invite_tokens')
    .select(['tenant_id', 'email'])
    .where('token', '=', token)
    .where('status', '=', 'pending')
    .where('expires_at', '>', new Date())
    .executeTakeFirst();

  if (!invite) return { ok: false, reason: INVITE_INVALID };
  // An invite is issued to one address.
  if (!sameEmail(invite.email, email)) return { ok: false, reason: INVITE_WRONG_EMAIL };
  return { ok: true, tenantId: invite.tenant_id };
}

/**
 * Claims an invite token and adds `userId` to its org, in one transaction.
 *
 * The claim is the UPDATE ... WHERE status='pending' (two simultaneous
 * redemptions race on the same row and only one sees it returned), and it
 * carries the email match so a mismatched attempt never touches the row. Doing
 * the membership insert in the same transaction means a failure there rolls the
 * claim back instead of burning a token the invitee still needs.
 *
 * Returns a `reason` instead of throwing because every caller renders the
 * failure to the user rather than treating it as an error. Shared by the
 * register route and the OAuth callback so both redeem through one path.
 */
export async function redeemInviteToken(
  token: string,
  email: string,
  userId: string
): Promise<InviteResult> {
  const tenantId = await db.transaction().execute(async (trx) => {
    const invite = await trx
      .updateTable('invite_tokens')
      .set({ status: 'accepted', accepted_at: new Date() })
      .where('token', '=', token)
      .where('status', '=', 'pending')
      .where('expires_at', '>', new Date())
      .where((eb) => eb(eb.fn('lower', ['email']), '=', email.trim().toLowerCase()))
      .returning('tenant_id')
      .executeTakeFirst();

    if (!invite) return null;

    // An invitee who is already a member (e.g. a returning user re-following
    // the link) just has the invite marked accepted.
    await trx
      .insertInto('members')
      .values({ user_id: userId, tenant_id: invite.tenant_id, org_role: 'worker' })
      .onConflict((oc) => oc.columns(['user_id', 'tenant_id']).doNothing())
      .execute();

    return invite.tenant_id;
  });

  if (tenantId) return { ok: true, tenantId };

  // Nothing was claimed; report why. If the check now passes, another request
  // won the race for this token, which is the same as it being used.
  const check = await checkInviteToken(token, email);
  return check.ok ? { ok: false, reason: INVITE_INVALID } : check;
}

/** Whether an account already uses `email`, so its invite is accepted by signing in, not registering. */
export async function accountExistsForEmail(email: string): Promise<boolean> {
  const row = await db
    .selectFrom('user')
    .select('id')
    .where((eb) => eb(eb.fn('lower', ['email']), '=', email.trim().toLowerCase()))
    .executeTakeFirst();
  return !!row;
}

/**
 * The org of an invite issued to `email` that `userId` already belongs to, or
 * null. Lets a member who re-opens an invite link they already used land in
 * the org instead of on an "already used" error.
 */
export async function joinedInviteTenant(
  token: string,
  email: string,
  userId: string
): Promise<string | null> {
  const row = await db
    .selectFrom('invite_tokens as it')
    .innerJoin('members as m', (join) =>
      join.onRef('m.tenant_id', '=', 'it.tenant_id').on('m.user_id', '=', userId)
    )
    .select('it.tenant_id')
    .where('it.token', '=', token)
    .where((eb) => eb(eb.fn('lower', ['it.email']), '=', email.trim().toLowerCase()))
    .executeTakeFirst();
  return row?.tenant_id ?? null;
}

/**
 * Accepts an invite for a signed-in user: redeems it (joining the org), or —
 * if they already joined through this same invite — reports that org again.
 */
export async function acceptInviteForUser(
  token: string,
  user: { id: string; email: string }
): Promise<InviteResult> {
  const redeemed = await redeemInviteToken(token, user.email, user.id);
  if (redeemed.ok) return redeemed;
  const joined = await joinedInviteTenant(token, user.email, user.id);
  return joined ? { ok: true, tenantId: joined } : redeemed;
}

/**
 * Whether the user has proven they own their email (verification link, or an
 * OAuth provider's verified email). Registration signs a new account in before
 * the email is verified, so anything found *by email* — rather than by a token
 * that was emailed — must check this first.
 */
async function hasVerifiedEmail(userId: string): Promise<boolean> {
  const row = await db
    .selectFrom('user')
    .select('email_verified')
    .where('id', '=', userId)
    .executeTakeFirst();
  return row?.email_verified === true;
}

/**
 * Open invites addressed to the user's email for orgs they haven't joined yet,
 * newest first. Only for a verified email: these tokens are found by address,
 * so an unverified account registered with someone else's address must not
 * see them. (The emailed link still works for anyone — holding it proves the
 * mailbox.)
 */
export async function listPendingInvitesForUser(user: { id: string; email: string }): Promise<PendingInvite[]> {
  if (!(await hasVerifiedEmail(user.id))) return [];
  const rows = await db
    .selectFrom('invite_tokens as it')
    .innerJoin('tenants as t', 't.id', 'it.tenant_id')
    .innerJoin('user as u', 'u.id', 'it.invited_by')
    .leftJoin('members as m', (join) =>
      join.onRef('m.tenant_id', '=', 'it.tenant_id').on('m.user_id', '=', user.id)
    )
    .select(['it.token', 'it.tenant_id', 't.name', 'u.first_name', 'u.last_name', 'u.username'])
    .where((eb) => eb(eb.fn('lower', ['it.email']), '=', user.email.trim().toLowerCase()))
    .where('it.status', '=', 'pending')
    .where('it.expires_at', '>', new Date())
    .where('m.user_id', 'is', null)
    .orderBy('it.created_at', 'desc')
    .execute();

  // One entry per org: an admin may have re-sent the invite (older ones are revoked, but be safe).
  const seen = new Set<string>();
  const invites: PendingInvite[] = [];
  for (const row of rows) {
    if (seen.has(row.tenant_id)) continue;
    seen.add(row.tenant_id);
    invites.push({
      token: row.token,
      tenantId: row.tenant_id,
      orgName: row.name,
      invitedBy: [row.first_name, row.last_name].filter(Boolean).join(' ') || row.username,
    });
  }
  return invites;
}

/**
 * Declines an open invite addressed to the user. Returns false if there was
 * none to decline, or the user's email isn't verified (see listPendingInvitesForUser).
 */
export async function declineInviteForUser(token: string, user: { id: string; email: string }): Promise<boolean> {
  if (!(await hasVerifiedEmail(user.id))) return false;
  const row = await db
    .updateTable('invite_tokens')
    .set({ status: 'declined' })
    .where('token', '=', token)
    .where('status', '=', 'pending')
    .where((eb) => eb(eb.fn('lower', ['email']), '=', user.email.trim().toLowerCase()))
    .returning('id')
    .executeTakeFirst();
  return !!row;
}

/**
 * Finds a free slug for `name` using `trx`: the base derivation, or the first
 * suffixed candidate (`-2`, `-3`, …) whose slug no tenant currently uses.
 *
 * Runs inside the caller's transaction so the free-slug check and the INSERT
 * that consumes it happen atomically. Two concurrent creators can still race to
 * the same free slug and one INSERT will fail on the unique constraint; that
 * surfaces as a thrown error to the caller, which is acceptable for this rare,
 * user-initiated action.
 */
async function findFreeSlug(trx: typeof db, name: string): Promise<string | null> {
  const base = deriveOrgSlug(name);
  if (!base) return null;

  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
    const candidate = slugCandidate(base, attempt);
    // e.g. an org named "Following" gets "following-2".
    if (isReservedSlug(candidate)) continue;
    const existing = await trx
      .selectFrom('tenants')
      .select('id')
      .where('slug', '=', candidate)
      .executeTakeFirst();
    if (!existing) return candidate;
  }
  return null;
}

/** True if a tenant already uses this exact (trimmed) display name. */
export async function tenantNameExists(name: string): Promise<boolean> {
  const row = await db
    .selectFrom('tenants')
    .select('id')
    .where('name', '=', name.trim())
    .executeTakeFirst();
  return !!row;
}

type CreateOrgOptions = {
  /**
   * When true, the transaction re-checks that the user has NO memberships (under
   * a row lock) before creating the org, and throws {@link Errors.USER_ALREADY_EXISTS}
   * if they do. The self-serve "promote yourself" flow sets this so two
   * concurrent requests from the same public user can't both create an org.
   * Registration leaves it off — a brand-new user has no memberships by
   * construction and must always get their org.
   */
  requireNoExistingMembership?: boolean;
};

/**
 * Creates an organization for an existing user and makes them its admin.
 *
 * Used by the self-serve "Create Organization" flow: a public user (no
 * memberships) promotes themselves. Derives a UNIQUE slug so two orgs with the
 * same name don't collide. Throws on failure — unlike {@link createOrgForNewUser},
 * the caller is an explicit user action, so a real error must reach them.
 *
 * The tenant INSERT and the admin-membership INSERT run in one transaction, so a
 * failure in either leaves no orphan tenant holding a leaked slug.
 */
export async function createOrgForUser(
  orgName: string,
  userId: string,
  options?: CreateOrgOptions
): Promise<{ id: string; name: string; slug: string }> {
  const trimmedName = orgName.trim();
  if (!trimmedName) throw Errors.INVALID_REQUEST;

  return db.transaction().execute(async (trx) => {
    // Lock the user row so concurrent create-own requests from the same user
    // serialize here; the second waits for the first to commit, then sees the
    // membership it created and is rejected below.
    if (options?.requireNoExistingMembership) {
      await trx
        .selectFrom('user')
        .select('id')
        .where('id', '=', userId)
        .forUpdate()
        .executeTakeFirst();

      const existingMembership = await trx
        .selectFrom('members')
        .select('user_id')
        .where('user_id', '=', userId)
        .executeTakeFirst();
      if (existingMembership) throw Errors.USER_ALREADY_EXISTS;
    }

    // `tenants.name` is UNIQUE in the schema, so a duplicate display name would
    // fail the INSERT with an untyped Postgres error (→ 500). Detect it here and
    // surface a clean 409 instead. (The slug suffix loop only resolves *slug*
    // collisions, which happen for distinct names that derive to the same slug.)
    const existingName = await trx
      .selectFrom('tenants')
      .select('id')
      .where('name', '=', trimmedName)
      .executeTakeFirst();
    if (existingName) throw Errors.ORG_NAME_TAKEN;

    const slug = await findFreeSlug(trx, trimmedName);
    if (!slug) throw Errors.ORG_NAME_INVALID;

    const tenant = await trx
      .insertInto('tenants')
      .values({ name: trimmedName, slug, branding_config: null })
      .returning(['id', 'name', 'slug'])
      .executeTakeFirst();
    if (!tenant) throw Errors.INTERNAL_ERROR;

    await trx
      .insertInto('members')
      .values({ user_id: userId, tenant_id: tenant.id, org_role: 'admin' })
      .execute();

    return { id: tenant.id, name: tenant.name, slug: tenant.slug };
  });
}

/**
 * Creates an organization for a newly registered user and makes them its admin.
 *
 * Failure is swallowed to a null return: a signup that succeeded should not be
 * undone because the optional org name collided. Delegates slug/creation to
 * {@link createOrgForUser} so the derivation lives in one place.
 */
export async function createOrgForNewUser(
  orgName: string,
  userId: string
): Promise<{ id: string; name: string; slug: string } | null> {
  const trimmedName = orgName.trim();
  if (!trimmedName || trimmedName.length > 100) return null;

  try {
    return await createOrgForUser(trimmedName, userId);
  } catch (orgError) {
    console.error('[createOrgForNewUser] Failed to create organization:', orgError);
    return null;
  }
}
