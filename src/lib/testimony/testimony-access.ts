/**
 * Who may read and edit a testimony.
 *
 * - The author can always read and edit their own.
 * - A testimony written while an org was active (`tenant_id` set) is shared
 *   with that org: every member can read it, and org admins can also edit it
 *   and mark it submitted.
 * - A testimony written with no org stays private to its author, even if they
 *   join an org later: saving never changes who can see it, only sharing it does.
 * - Deleting is author-only (handled by the delete query, not here).
 *
 * `viewerTenantId` must be an org the caller's membership was already checked
 * for, and `viewerOrgRole` the role that check returned.
 */
export interface TestimonyAccessInput {
  viewerId: string;
  ownerId: string;
  rowTenantId: string | null;
  viewerTenantId?: string | null;
  viewerOrgRole?: string | null;
}

export interface TestimonyAccess {
  read: boolean;
  edit: boolean;
}

export function testimonyAccess(input: TestimonyAccessInput): TestimonyAccess {
  if (input.viewerId === input.ownerId) return { read: true, edit: true };
  const sameOrg = !!input.rowTenantId && !!input.viewerTenantId && input.rowTenantId === input.viewerTenantId;
  if (!sameOrg) return { read: false, edit: false };
  return { read: true, edit: input.viewerOrgRole === 'admin' };
}

/** Who can see the author's own testimony, in words. */
export function audienceLabel(orgName: string | null | undefined): string {
  return orgName ? `Shared with ${orgName}` : 'Only you can see this';
}

/** The org a caller acts in after a membership check, passed to testimony queries. */
export interface TestimonyOrgContext {
  tenantId: string;
  orgRole: string;
}
