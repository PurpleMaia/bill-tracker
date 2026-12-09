/**
 * Finishing a join (accepting an org invite) with a full page load.
 *
 * Joining changes who the user is in the app — memberships, active org, which
 * bills the board shows — and patching all of that client-side raced with
 * other state updates (the login redirect, the initial tenant pick). Instead
 * we record the new org as the active one and reload: every context rebuilds
 * from the server, and the board opens on that org's bills.
 */

/** localStorage key AuthContext restores the active org from. */
export const ACTIVE_TENANT_KEY = 'activeTenantId';

/** sessionStorage note, read once by the board after a join. */
export const JOINED_ORG_KEY = 'joinedOrg';

/** Where a new member lands: the tracker, on the org's bills (All Bills). */
export const JOINED_ORG_PATH = '/tracker';

export interface JoinedOrgNote {
  tenantId: string;
  orgName: string | null;
}

/** Makes `tenantId` the active org and reloads into its board. */
export function openJoinedOrg(tenantId: string, orgName: string | null = null): void {
  try {
    localStorage.setItem(ACTIVE_TENANT_KEY, tenantId);
    sessionStorage.setItem(JOINED_ORG_KEY, JSON.stringify({ tenantId, orgName } satisfies JoinedOrgNote));
  } catch {
    // Storage blocked: the reload still lands on the board, just maybe not on this org.
  }
  window.location.assign(JOINED_ORG_PATH);
}

/** Reads and clears the note left by openJoinedOrg (null if there was none). */
export function takeJoinedOrgNote(): JoinedOrgNote | null {
  try {
    const raw = sessionStorage.getItem(JOINED_ORG_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(JOINED_ORG_KEY);
    const parsed = JSON.parse(raw);
    return typeof parsed?.tenantId === 'string'
      ? { tenantId: parsed.tenantId, orgName: typeof parsed.orgName === 'string' ? parsed.orgName : null }
      : null;
  } catch {
    return null;
  }
}
