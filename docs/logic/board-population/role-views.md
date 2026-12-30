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
| Open Find Bills, Community (Browse and public boards), `/` and `/learn` | ✓ | ✓ | ✓ | ✓ | Public pages. Signed out, they carry the public header (`SiteHeader`) |
| Open Your Tracker, Take Action, Following, the Guide, a bill's testimony or contact page | | ✓ | ✓ | ✓ | Server: `MembersOnly` in each section's `layout.tsx` sends signed-out visitors to login and back. Data is guarded separately |
| Search bills and open a bill | ✓ | ✓ | ✓ | ✓ | Public endpoints |
| Browse public organization boards | ✓ | ✓ | ✓ | ✓ | Server: only tenants with `public_board` |
| Track a bill | (logs in first, then it is tracked) | ✓ (for themselves) | ✓ | ✓ | Server: `requireSession`, plus `requireMembership` when in an org |
| Follow a public organization | | ✓ | ✓ | ✓ | Server: `requireSession` |
| Write testimony, log legislator contacts | | ✓ | ✓ | ✓ | Server: `requireSession`, plus `requireMembership` when in an org |
| See teammates' testimony and contacts (who is drafting or submitted in Take Action → Drafts and Submitted, who contacted, bill-card chips) | | | ✓ | ✓ | Server: `requireMembership`; only rows stamped with that org's `tenant_id` (`db/queries/testimony.ts`, `legislator-contacts.ts`) |
| Say where you stand on a bill (private: no teammate or admin can see it) | | ✓ | ✓ | ✓ | Server: `requireSession`; every query is by the session's own user id |
| See which teammates track a bill in Find Bills; have Recommended leave those bills out | | | ✓ | ✓ | Server, inside the queries (`getTeammateTrackers`, `getRecommendedBills`): the viewer must be in `members` |
| Edit a teammate's testimony or mark it submitted | | | | ✓ | Server: `testimonyAccess` (`lib/testimony/testimony-access.ts`) in `updateTestimony` / `markTestimonySubmittedById`. Submitted testimony can't be edited by anyone until its author or an org admin moves it back to drafts. Deleting stays author-only. Testimony started with no org active stays private to its author, even after they join one; the writer says who can see it, and only the author can share it (`shareTestimony`, one way) |
| Turn on AI summaries | | ✓ | ✓ | ✓ | Server: `requireAiOptIn()` reads the saved preference |
| See the organization's bills ("All Bills") and tags | | | ✓ | ✓ | Server: `requireMembership` |
| See an org's tags on its public board | ✓ | ✓ | ✓ | ✓ | Tags ride on the public board's bills (`getOrgBoardContents`). On another org's board, tags are display-only: no tag picker for the viewer's own org |
| Apply tags to a bill | | | ✓ | ✓ | Server: `requireMembership` + `canApplyTags` (`permissions.ts`) in `updateBillTagsAction` / `POST api/bills/[id]/tags`. UI: `canApplyTags`, own-org boards only (`boardMode !== 'active-boards'`) |
| Move a bill to another stage for the organization | | | | ✓ | Server: `requireAdmin` in `updateBillStatusAction`, `canCommitStatus` in `PATCH api/bills/[id]`. UI: `canCommitStatus` in `kanban-board.tsx` |
| Create, rename, delete tags; bulk-tag bills | | | | ✓ | Server: `requireAdmin` in `actions/tags.ts`. UI: the Tags dialog, shown to admins only (`kanban-header.tsx`) |
| Assign bills to members | | | | ✓ | Server, inside the query (`db/queries/bill-assignment.ts`), not in a guard. Legacy admins and supervisors also pass. The Admin page's bulk assign uses `assignMultipleBillsToUsers`: `requireAdmin`, and every person must be a member |
| Invite members, change their role, remove them from the organization | | | | ✓ | Server: `requireAdmin`; removal also checks they are a member (`removeMemberFromOrg` in `actions/admin.ts`). Their account and the bills they tracked are kept |
| Archive an account, approve or deny an account request, set a supervisor | | | | | Server: site-wide admin only (`verifyPlatformAdmin` in `actions/admin.ts`). An org admin role is never enough, because anyone can create an organization |
| Make the board public, edit the description | | | | ✓ | Server: `requireAdmin` |
| Remove a bill from the organization's board | | | | ✓ | Server: `requireAdmin` |
| View `/analytics` | | | | | Server: sysadmin only (`requireSysadmin`, and a 404 page for everyone else) |

Notes on the matrix:

- A worker's cards never move, on "My Bills" or "All Bills". Everything else on
  the card (testimony, tags, tracking) works.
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
- **Org member, "All Bills":** every bill anyone in the organization tracks. The
  same choice applies to Take Action, where each row names who tracks a bill the
  viewer doesn't. On the board itself only org admins see who tracks a card.
- **Community → an organization's board:** that organization's tracked bills
  and statuses, read-only, if the organization set `public_board`.

## The Admin page

Org admins only: the Admin tab in the tracker's view switcher. A member who is
not an admin of the active organization gets the board instead.

- **People:** members, their role and how many bills they track, then the
  newest invite per email address that is waiting, expired or declined.
- **Bills:** the bills "All Bills" shows, at the organization's own status,
  with who has each. Bills still moving that no current member tracks come
  first. That happens when someone is removed: their tracking rows stay, so
  the bill stays on the board. Unticking the last person takes it off.

## Status changes

Only an org admin changes a bill's status (`canCommitStatus` in
`permissions.ts`). The server refuses everyone else.

1. An **admin** drags a card, with "Detailed kanban columns" on in Settings.
   The simplified board has no dragging. The move writes `org_bills`.
2. The public status in `bills.bill_status` is then recomputed from all
   organizations' statuses. See "Bill status" in the
   [architecture guide](../../architecture/ARCHITECTURE.md#bill-status).

Workers used to ask for a move and an admin approved it. That was retired in
December 2026: no page shows or creates a request, and `POST /api/proposals`
answers 410. The `pending_proposals` table and the route's other methods are
still there, for requests made before that.

## Legacy roles

Before organizations existed, a single `user.role` column held `admin`,
`supervisor`, `intern`, or `user`. It is still read in a few places:

- `requireAdmin` with no tenant id falls back to `user.role === 'admin'`.
- `canAssignBills`, `canTrackOwnBills` and `getAssignableRoles` in
  `permissions.ts`, and the role check inside the bill-assignment query.
- The supervisor dashboard in the tracker, the site-wide account actions in
  `actions/admin.ts` (no page calls the ones that approve accounts), and the
  `supervisor_users` table.
- `PATCH /api/proposals` with no tenant: a legacy `admin` or `supervisor` can
  approve an old request that has no organization, which writes the public
  `bills.bill_status` directly. No new ones can be made.

Write new permission checks against `org_role` and `system_role`, not
`user.role`. Put the rule in a pure helper in `permissions.ts` and call it from
both the server entry point and the UI, so the two cannot drift apart and the
rule can be unit-tested.

## Diagram

`Tracker Board Population.drawio` and its `.svg` export in this folder show how
the board's bill list is assembled. The diagram predates some of the rules
above; where they differ, this document and the code are current.
