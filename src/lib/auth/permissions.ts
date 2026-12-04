// ==============================================
// PERMISSION HELPER FUNCTIONS
// ==============================================
// Pure, dependency-free role checks shared across UI, server actions, and API
// routes. Keeping them in one place keeps authorization rules consistent and
// unit-testable (see __tests__/permissions.test.ts).

/**
 * Checks if a user has permission to assign bills to others.
 * Admins (legacy role or org role) and supervisors can assign bills.
 *
 * @param user User object with role property
 * @param orgRole Optional org-level role from tenant membership
 * @returns True if user can assign bills, false otherwise
 */
export function canAssignBills(user: { role: string } | null | undefined, orgRole?: string): boolean {
  if (!user) return false;
  if (orgRole === 'admin') return true;
  return user.role === 'admin' || user.role === 'supervisor';
}

/**
 * Checks if a user can track their own bills.
 * Interns cannot track their own bills, only receive assignments.
 * All other roles can track their own bills.
 *
 * @param user User object with role property
 * @returns True if user can track their own bills, false otherwise
 */
export function canTrackOwnBills(user: { role: string } | null | undefined): boolean {
  if (!user) return false;
  return user.role !== 'intern';
}

/**
 * Gets the list of roles that a user can assign bills to.
 * Admins can assign to interns and supervisors.
 * Supervisors can only assign to interns (filtered by adoption in backend).
 *
 * @param userRole The role of the user making the assignment
 * @returns Array of role strings that can receive assignments
 */
export function getAssignableRoles(userRole: string): string[] {
  if (userRole === 'admin') {
    return ['intern', 'supervisor'];
  } else if (userRole === 'supervisor') {
    return ['intern'];
  }
  return [];
}

/**
 * Checks if a user can directly commit (not just propose) a bill status change.
 * Only org admins may commit; everyone else proposes for review.
 *
 * @param orgRole Org-level role from tenant membership
 * @returns True if the user can commit status changes directly
 */
export function canCommitStatus(orgRole?: string): boolean {
  return orgRole === 'admin';
}

/**
 * Checks if an org member can apply (add/remove) their org's tags on a bill.
 * Any member (admin or worker) may; creating, renaming, deleting tags and bulk
 * tagging stay admin-only. Used by the server (updateBillTagsAction, POST
 * /api/bills/[id]/tags) and the UI (tag selectors), so the two can't drift.
 * The UI additionally hides the picker on another org's board.
 *
 * @param orgRole Org-level role from tenant membership (undefined = no org)
 * @returns True for org admins and workers
 */
export function canApplyTags(orgRole?: string): boolean {
  return orgRole === 'admin' || orgRole === 'worker';
}

/**
 * Checks if a user is a platform sysadmin (system_role), e.g. for the
 * analytics dashboard. Distinct from the legacy `role === 'admin'`.
 *
 * @param user User object with systemRole property
 * @returns True only for systemRole 'sysadmin'
 */
export function isSysadmin(user: { systemRole?: string } | null | undefined): boolean {
  return user?.systemRole === 'sysadmin';
}
