# Who can see and do what

What each kind of user sees on the board and which actions they may take.

Read the "Enforced by" column before relying on a rule. Some rules are checked
on the server by a guard (`src/lib/auth/auth-guards.ts`). Others are only
applied in the UI, which means a caller who skips the UI is not stopped.

## The kinds of user

| Kind | How the code identifies them |
|---|---|
| Signed out | No valid session cookie |
| Signed in, no organization | A session, and no row in `members` |
| Org worker | `members.org_role = 'worker'` for the active organization |
| Org admin | `members.org_role = 'admin'` for the active organization |
| Sysadmin | `user.system_role = 'sysadmin'` (platform-wide, independent of any organization) |

A user's role belongs to an organization, not to the user. The active
organization is `activeTenant` in `AuthContext`.

## What each can do

| Action | Signed out | No organization | Org worker | Org admin | Enforced by |
|---|:-:|:-:|:-:|:-:|---|
| Search bills and open a bill | ✓ | ✓ | ✓ | ✓ | Public endpoints |
| Browse public organization boards | ✓ | ✓ | ✓ | ✓ | Server: only tenants with `public_board` |
| Track a bill | | ✓ (for themselves) | ✓ | ✓ | Server: `requireSession`, plus `requireMembership` when in an org |
| Follow a public organization | | ✓ | ✓ | ✓ | Server: `requireSession` |
| Write testimony, log legislator contacts | | ✓ | ✓ | ✓ | Server: `requireSession`, plus `requireMembership` when in an org |
| See teammates' testimony and contacts (who is drafting or submitted in Take Action → Drafts and Submitted, who contacted, bill-card chips) | | | ✓ | ✓ | Server: `requireMembership`; only rows stamped with that org's `tenant_id` (`db/queries/testimony.ts`, `legislator-contacts.ts`) |
| Edit a teammate's testimony or mark it submitted | | | | ✓ | Server: `testimonyAccess` (`lib/testimony/testimony-access.ts`) in `updateTestimony` / `markTestimonySubmittedById`. Deleting stays author-only. Testimony written with no org active stays private to its author |
| Turn on AI summaries | | ✓ | ✓ | ✓ | Server: `requireAiOptIn()` reads the saved preference |
| See the organization's bills ("All Bills") and tags | | | ✓ | ✓ | Server: `requireMembership` |
| See an org's tags on its public board | ✓ | ✓ | ✓ | ✓ | Tags ride on the public board's bills (`getOrgBoardContents`). On another org's board, tags are display-only: no tag picker for the viewer's own org |
| Apply tags to a bill | | | ✓ | ✓ | Server: `requireMembership` + `canApplyTags` (`permissions.ts`) in `updateBillTagsAction` / `POST api/bills/[id]/tags`. UI: `canApplyTags`, own-org boards only (`boardMode !== 'active-boards'`) |
| Commit a bill's status for the organization | | | UI: creates a proposal instead | ✓ | **UI only.** The server accepts any member (`actions/bills.ts`, `api/bills/[id]`) |
| Approve or reject a proposal | | | | ✓ | Server: `orgRole === 'admin'` in `actions/proposals.ts` |
| Create, rename, delete tags; bulk-tag bills | | | | ✓ | Server: `requireAdmin` in `actions/tags.ts`. UI: the Tags dialog, shown to admins only (`kanban-header.tsx`) |
| Assign bills to members | | | | ✓ | Server, inside the query (`db/queries/bill-assignment.ts`), not in a guard. Legacy admins and supervisors also pass. The Admin page's bulk assign uses `assignMultipleBillsToUsers`: `requireAdmin`, and every person must be a member |
| Invite members, change their role, remove them from the organization | | | | ✓ | Server: `requireAdmin`; removal also checks they are a member (`removeMemberFromOrg` in `actions/admin.ts`). Their account and the bills they tracked are kept |
| Archive an account, approve or deny an account request, set a supervisor | | | | | Server: site-wide admin only (`verifyPlatformAdmin` in `actions/admin.ts`). An org admin role is never enough, because anyone can create an organization |
| Make the board public, edit the description | | | | ✓ | Server: `requireAdmin` |
| Remove a bill from the organization's board | | | | ✓ | Server: `requireAdmin` |
| View `/analytics` | | | | | Server: sysadmin only (`requireSysadmin`, and a 404 page for everyone else) |

Notes on the matrix:

- A worker viewing "All Bills" gets a read-only board. A worker can move cards
  only on "My Bills", where the move becomes a proposal.
- Tag ids are always checked against the tenant, so one organization can never
  use another's tags. The single-bill tagging query does not check that the
  bill is on the organization's board; the bulk one does.
- `requireAdmin` answers **401**, not 403, to a signed-in member who is not an
  admin.

## What appears on the board

- **Signed out:** food-related bills with their public (derived) status,
  read-only.
- **No organization:** the bills the user tracks ("My Bills"). The status shown
  is the public one and the user cannot change it.
- **Org member, "My Bills":** bills that member tracks, with the organization's
  status for each.
- **Org member, "All Bills":** every bill anyone in the organization tracks.
- **Community → an organization's board:** that organization's tracked bills
  and statuses, read-only, if the organization set `public_board`.

## The Admin page

Org admins only: the Admin tab in the tracker's view switcher. A member who is
not an admin of the active organization gets the board instead.

- **To review:** the organization's pending proposals, each with Approve and
  Reject. The page opens here when something is waiting, otherwise on People.
- **People:** members, their role and how many bills they track, then the
  newest invite per email address that is waiting, expired or declined.
- **Bills:** the bills "All Bills" shows, at the organization's own status,
  with who has each. Bills still moving that no current member tracks come
  first. That happens when someone is removed: their tracking rows stay, so
  the bill stays on the board. Unticking the last person takes it off.

## Status changes

The intended rule: only an org admin commits a status (`canCommitStatus` in
`permissions.ts`).

1. A **worker** drags a card. The card shows as pending and a row is added to
   `pending_proposals`. The worker can undo it.
2. An **admin** approves or rejects it. Approval writes the organization's
   status to `org_bills`.
3. An **admin** dragging a card skips the proposal and writes `org_bills`
   directly.
4. After either write, the public status in `bills.bill_status` is recomputed
   from all organizations' statuses. See "Bill status" in the
   [architecture guide](../../architecture/ARCHITECTURE.md#bill-status).

Steps 1 and 3 are separated by the UI only (`use-human-proposals.ts`,
`kanban-board.tsx`). The status-update action and route check that the caller
is a member of the organization, not that they are an admin. Treat this as a
known gap, and do not describe the rule as server-enforced until the admin
check is added there.

## Legacy roles

Before organizations existed, a single `user.role` column held `admin`,
`supervisor`, `intern`, or `user`. It is still read in a few places:

- `requireAdmin` with no tenant id falls back to `user.role === 'admin'`.
- `canAssignBills`, `canTrackOwnBills` and `getAssignableRoles` in
  `permissions.ts`, and the role check inside the bill-assignment query.
- The supervisor dashboard in the tracker, the site-wide account actions in
  `actions/admin.ts` (no page calls the ones that approve accounts), and the
  `supervisor_users` table.
- Proposals with no tenant: any signed-in user can create one, and a legacy
  `admin` or `supervisor` can approve it. Approval with no tenant writes the
  public `bills.bill_status` directly.

Write new permission checks against `org_role` and `system_role`, not
`user.role`. Put the rule in a pure helper in `permissions.ts` and call it from
both the server entry point and the UI, so the two cannot drift apart and the
rule can be unit-tested.

## Diagram

`Tracker Board Population.drawio` and its `.svg` export in this folder show how
the board's bill list is assembled. The diagram predates some of the rules
above; where they differ, this document and the code are current.
