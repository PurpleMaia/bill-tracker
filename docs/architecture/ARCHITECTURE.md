# Hawaiʻi Bill Tracker: Architecture Guide

How the codebase is organized, how a request travels through it, and where to
put new code. Written for a developer or a coding agent who has never seen the
repository.

For setup, see the [README](../../README.md). For the PR workflow, see
[CONTRIBUTING](../../CONTRIBUTING.md). Agents should also read
[CLAUDE.md](../../CLAUDE.md), which states the same rules more tersely.

## Contents

1. [What the app does](#what-the-app-does)
2. [The system around it](#the-system-around-it)
3. [Tech stack](#tech-stack)
4. [Directory structure](#directory-structure)
5. [Pages and navigation](#pages-and-navigation)
6. [One request, end to end](#one-request-end-to-end)
7. [Data access: the switchable data-client](#data-access-the-switchable-data-client)
8. [Authentication and authorization](#authentication-and-authorization)
9. [Multi-tenancy](#multi-tenancy)
10. [Bill status](#bill-status)
11. [Client-side state](#client-side-state)
12. [The Kanban board](#the-kanban-board)
13. [Feature areas](#feature-areas)
14. [Data model](#data-model)
15. [Patterns you will see everywhere](#patterns-you-will-see-everywhere)
16. [Common tasks](#common-tasks)
17. [Known technical debt](#known-technical-debt)

---

## What the app does

Hawaiʻi Bill Tracker helps people follow bills in the Hawaiʻi State Legislature
and act on them. Tracking is the surface; the purpose is action. A user can
understand a bill in plain language, see when it matters, draft testimony, and
contact the legislators who decide its fate.

The main ideas:

- **Bills** are global records. They come from the Legislature's website by way
  of a separate service, `bill-scraper`.
- **Find Bills** is search across every bill, with filters for status, year,
  companion and fiscal bills, committee, and legislator, plus recommendations
  based on a user's interests.
- **Your Tracker** is a Kanban board of the bills a user or their organization
  tracks. Columns are stages of the legislative pipeline. Cards show deadlines,
  committees, and the latest status line. A bill that has failed says why.
- **Take Action** collects testimony drafting and legislator outreach. The
  contact list changes with the bill's stage: committee chairs before a
  hearing, conferees in conference, the Governor at the end.
- **Community** lists organizations that have made their board public. A user
  can follow an organization and track the same bills. A public board can also
  be embedded on the organization's own website.
- **Organizations** (tenants in the code) share a board. Each has its own
  status per bill, its own tags, and members who are admins or workers.
- **AI features are opt-in.** Summaries of bill versions, committee reports,
  and version differences are generated only for users who turned them on.

## The system around it

```
 capitol.hawaii.gov
        │ scraped by
        ▼
 ┌──────────────┐  writes bills, status_updates,   ┌──────────────┐
 │ bill-scraper │  versions, reports, legislators  │  PostgreSQL  │
 │ (other repo) │ ───────────────────────────────► │              │
 └──────▲───────┘                                  └──────▲───────┘
        │ SCRAPER_API_URL (fetch or refresh one bill)     │ Kysely
        │                                                 │
 ┌──────┴─────────────────────────────────────────────────┴───────┐
 │                  this repo: Next.js app                        │
 │  browser ─► data-client ─► route or server action ─► db/queries│
 └──────┬──────────────────────┬──────────────────────┬───────────┘
        ▼                      ▼                      ▼
     OpenAI                 Resend              Google OAuth
  (summaries,          (verify, reset,           (sign-in)
   classification)      invite emails)
```

**This app is complementary to `bill-scraper`, a separate codebase.** The two
form one system around one shared database:

| | `bill-scraper` | This app |
|---|---|---|
| Role | Collects legislative data | Presents it and lets people act on it |
| Populates | `bills`, `status_updates`, `bill_versions`, `committee_reports`, `legislators`, `committees`, `scraping_stats` | Users, tenants, tracking, `org_bills`, tags, proposals, testimony, contact logs, usage events |
| Reads | The Legislature's website | The database |

Consequences worth remembering:

- This repository does not scrape. Every bill a user sees was fetched from the
  database, and the scraper put it there. A database the scraper has never
  written to has no bills in it.
- The schema is defined by the migrations in this repository, but the scraper
  depends on it too. Renaming or dropping a column the scraper writes is a
  change to both codebases.
- The app talks to the scraper directly in one place, `src/services/scraper.ts`,
  to ask for a single bill to be fetched or refreshed.
- When bill data is missing or wrong, look at the scraper first.
- The split is by table, with exceptions. This app also writes a few columns
  of `bills` (`bill_status`, `dead`, `current_committee`, `food_related`,
  `ai_misclassification_type`), fills `bill_introducers`, and saves AI
  summaries onto `bill_versions` and `committee_reports`. The
  [Bill status](#bill-status) table lists each writer.

Diagrams in this folder and in `docs/logic/` (draw.io sources with SVG exports)
show the same system at other levels of detail. They are older than this text,
so where they disagree with it, trust this text and the code.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router, Turbopack in dev) |
| Language | TypeScript |
| Runtime and package manager | Node 22.x, pnpm 10 |
| UI | React 18, shadcn/ui on Radix, Tailwind CSS (light theme only), lucide-react |
| Database | PostgreSQL |
| Queries | Kysely, a type-safe query builder (not an ORM), on the `pg` driver |
| Schema types | `kysely-codegen` writes `src/db/types.ts` |
| Migrations | `golang-migrate`, sequential `.sql` files, run by shell scripts |
| Auth | Custom sessions: SHA-256 hashed token in an HttpOnly cookie, bcrypt passwords, optional Google OAuth |
| State | React Context and TanStack React Query |
| Validation | Zod |
| AI | OpenAI SDK (`src/services/llm.ts`), any OpenAI-compatible endpoint |
| Email | Resend (`src/services/email.ts`) |
| Error tracking | Sentry SDK reporting to Better Stack (`src/services/error-tracking.ts`), off unless `NEXT_PUBLIC_SENTRY_DSN` is set |
| Rich text | Tiptap (testimony editor) |
| Exports | `pdfmake` and `docx` (testimony), `xlsx` and `csv-writer` (bill lists) |
| Bill diffing | `hawaii-bill-diff` |
| Drag and drop | `@hello-pangea/dnd` |
| Tests | Vitest |

## Directory structure

```
src/
├── app/                        Next.js App Router
│   ├── layout.tsx              Root layout: resolves the session, mounts providers
│   ├── (main)/                 Pages that share the header and navigation
│   ├── bills/[id]/             Full-page testimony editor and contact flow for one bill
│   ├── embed/[slug]/           Public board in an iframe-friendly shell
│   ├── login/ register/ reset-password/ verify-email/ learn/
│   ├── actions/                Server Actions ('use server'), one file per domain (19)
│   └── api/                    REST route handlers (60 route files)
│
├── components/                 React components by area
│   ├── ui/                     shadcn/ui primitives
│   ├── kanban/                 Board, columns, cards, bill dialog, versions panel
│   ├── search/                 Find Bills
│   ├── take-action/ testimony/ Testimony and legislator outreach
│   ├── boards/                 Community: org boards, public boards, embed
│   ├── recommendations/ tour/ learn/ calendar/ analytics/ settings/
│   └── admin/ supervisor/ auth/ tags/ main/ bills/ llm/ scraper/
│
├── hooks/
│   ├── contexts/               AuthContext, BillsContext, KanbanBoardContext,
│   │                           CommitteeNamesContext
│   ├── bills/                  use-bill-crud, use-llm-suggestions
│   └── use-*.ts                React Query and UI hooks
│
├── lib/                        Pure logic. NO database access. No barrel files.
│   ├── data-client/            The transport seam (see below)
│   ├── auth/                   auth-guards, session, cookies, permissions, validators,
│   │                           OAuth registry, rate limits, initial-auth
│   ├── bills/                  kanban-columns, derived-status, dead-bill, search,
│   │                           filters, stages, recommendation ranking, CSV
│   ├── testimony/              eligibility, hearing schedule, rounds, session deadlines
│   ├── testimony-export/       Tiptap → PDF and DOCX
│   ├── versions/               version diff and labels
│   ├── legislators/            contact stage, scripts, introducer links
│   ├── analytics/ boards/ calendar/ glossary/ recommendations/
│   ├── take-action/ tenants/ tour/ ai/
│   ├── core/                   utils, errors, app-url, rate limiter, react-query, providers
│   └── __tests__/              Every test file, flat
│
├── db/                         Everything about our Postgres
│   ├── queries/                THE data-access layer: every Kysely query (26 files)
│   ├── kysely/                 client.ts (pool singleton), driver.ts (retry driver)
│   ├── migrations/             000001 … 000039, each with .up.sql and .down.sql
│   └── types.ts                GENERATED by kysely-codegen. Do not edit.
│
├── services/                   Third-party integrations ONLY
│   ├── llm.ts                  OpenAI: summaries, status classification
│   ├── email.ts                Resend
│   ├── scraper.ts              bill-scraper client
│   ├── google-oauth.ts, oauth/ Google sign-in behind a provider registry
│   ├── error-tracking.ts       Error-tracking SDK settings (shared by server and browser)
│   └── bill-html.ts, bill-diff.ts   Fetch and diff bill text from capitol.hawaii.gov
│
├── types/                      Shared TypeScript types (legislation, user, tenant, …)
└── data/                       Static JSON: session deadlines, Capitol API spec (v1.json)

scripts/
├── migrations/                 Shell wrappers around golang-migrate
├── evaluate/                   Offline evaluation of the status classifier and dead-bill logic
└── *.ts                        One-off maintenance and seed scripts (run with `npx tsx`)
```

### Where does this code go?

| You are writing… | Put it in… |
|---|---|
| A database query | `src/db/queries/<domain>.ts`. Row → client-shape mappers live in `bill-mappers.ts` |
| A call to OpenAI, Resend, the scraper, or Google | `src/services/` |
| Logic with no database and no network | `src/lib/<domain>/`, with a test in `src/lib/__tests__/` |
| A server entry point for the client | A server action in `src/app/actions/<domain>.ts` **and** a route in `src/app/api/` |
| A client call to the server | `src/lib/data-client/<domain>.client.ts`, then call `data.<domain>.<op>()` |
| An auth check | A guard from `@/lib/auth/auth-guards` |
| A permission rule (who may do X) | `src/lib/auth/permissions.ts` |

## Pages and navigation

The header shows four tabs: **Find Bills**, **Your Tracker**, **Take Action**,
**Community**.

| URL | What it is |
|---|---|
| `/` | Public landing page for beta signups (`src/app/page.tsx`, `components/landing/`). Signed-in people, and old `/?bill=<id>` links, are redirected to `/find-bills`. The beta form is UI only: nothing is saved yet |
| `/find-bills` | Find Bills: search, filters, recommendations |
| `/tracker` | Your Tracker: the board, with spreadsheet and calendar views, plus the Admin page (People, Bills) and the supervisor dashboard |
| `/take-action` | Take Action landing |
| `/take-action/testimony`, `/hearings`, `/drafts`, `/submitted` | Testimony lists (Drafts and Submitted include teammates' testimony for the active org) |
| `/take-action/contact` | Contact legislators and the outreach log |
| `/community` | What other organizations track, compared with your board, with Track on each bill (`boards/community-list.tsx`; order and wording in `lib/boards/community.ts`). The search is `?q=` in the address; `hooks/use-list-place.ts` brings people back to where they were in the list after opening a board |
| `/community/following` | What the organizations you follow added in the last two weeks (`recentlyAdded` in `lib/boards/community.ts`, from the first `user_bills.adopted_at` per board), then those organizations. Old `?org=<id>` links forward to that board |
| `/community/your-organization` | Forwards an admin to their own org board |
| `/community/[slug]` | One organization's board: public, or its admin's preview while private |
| `/embed/[slug]` | The same board for iframes. The only path other sites may frame |
| `/bills/[id]/testimony`, `/bills/[id]/contact` | Full-page editor and contact flow for one bill |
| `/guide` | Getting-started guide |
| `/learn` | Public "How a bill becomes law" page: basics, six stages, questions, words. `?bill=<id>` marks where that bill is. Stage ids come from `PROGRESS_STAGES`, because glossary "Learn more" links land on them |
| `/analytics` | Usage dashboard. Sysadmin only; everyone else gets a 404 |
| `/login`, `/register`, `/verify-email`, `/reset-password` | Auth pages. `/register` needs `?invite=`; without one it goes to the beta form at `/#beta` |
| `/privacy` | Public privacy statement and contact address (`lib/core/contact.ts`). Update it, and its date, when what we store or share about people changes |
| `/invite/[token]` | Accepts an org invite for someone who already has an account |

Older URLs (`/discover`, `/your-bills`, `/boards`, `/testimonies`, `/org/:slug`)
redirect to the current ones. The redirects and the framing headers are in
`next.config.ts`.

A bill opens as a dialog over the current page, driven by a `?bill=` query
parameter (`src/lib/bills/bill-dialog-url.ts`). It only works on pages that
render `<UrlBillDetailsDialog />` (`components/kanban/url-bill-details-dialog.tsx`):
the tracker board, spreadsheet and calendar, and Find Bills. The shared layout
does not mount it. A new page that should open bills must render it once and
call `useBillDialogParam().open(id)` (`src/hooks/use-bill-dialog-param.ts`).

`/take-action` itself is a redirect to its first tab. The section tabs under
the header render only for signed-in users (`components/main/header-subnav.tsx`).

## One request, end to end

Loading the board, traced through every layer:

```
1. src/hooks/contexts/bills-context.tsx
     data.bills.getBills({ tenantId, viewMode, showArchived })

2. src/lib/data-client/bills.client.ts
     defineClient('bills', { getBills: { action: getBillsAction, fetch: getBillsFetch } })
     pickTransport('bills.getBills') → 'fetch' (default) or 'action'

3a. fetch arm:  GET /api/bills → src/app/api/bills/route.ts
3b. action arm: getBillsAction() in src/app/actions/bills.ts

4. Either arm authorizes with a guard, here optionalSession, because the
   bills list has a signed-out branch

5. Either arm calls the same functions in src/db/queries/bills-read.ts
   (getUserTrackedBills, getAllTrackedBills, getAllFoodRelatedBills), which
   run the Kysely queries and map rows with bill-mappers.ts

6. The data-client unwraps the HTTP body or the ActionResult and returns
   Bill[] to the caller, or throws
```

Every flag-switched operation follows this shape. To trace an unfamiliar
feature, find its `data.<domain>.<op>` call, open
`src/lib/data-client/<domain>.client.ts`, and follow either arm.

## Data access: the switchable data-client

This is the most important idea in the codebase. Every data operation has two
interchangeable implementations over the same `db/queries` function:

1. a **Server Action** in `src/app/actions/<domain>.ts`, and
2. an **API route** in `src/app/api/`, called by a fetch wrapper in
   `src/lib/data-client/<domain>.client.ts`.

Server Actions are the idiomatic Next.js choice, but they were measured slower
in this app. Both paths are kept so the team can switch without touching
callers.

**Client code calls `data.*` and nothing else:**

```typescript
import { data } from '@/lib/data-client';
const bills = await data.bills.getBills({ viewMode, showArchived, tenantId });
```

Domains (`src/lib/data-client/index.ts`): `auth`, `bills`,
`access`, `preferences`, `profile`, `testimony`, `boards`, `summaries`,
`legislators`, `committees`, `calendar`, `contacts`, `comments`, `notifications`, `billViews`,
`positions`, `recommendations`, `analytics`.

**Choosing the transport** (`transport.ts`). The global default comes from
`NEXT_PUBLIC_DATA_TRANSPORT` (`fetch` or `action`, defaulting to `fetch`).
`NEXT_PUBLIC_*` values are inlined at build time, so this is a per-deploy
choice. An `OVERRIDES` map keyed `'domain.op'` pins single operations. For
example `analytics.track` is pinned to `fetch` because it uses `sendBeacon`,
which survives a page unload and a server action cannot.

**The contract** (`define-client.ts`). For every operation the two arms take
identical parameters and resolve to the same plain value, throwing on error.
Switchable server actions return the bare value and throw; the fetch wrapper
unwraps the HTTP body to the same value. (`ActionResult<T>` exists only in
`actions/admin.ts`, which is not switchable.) `defineClient` derives the public type from the action
arm and requires the fetch arm to match it, so a mismatch is a type error.

**The fetch arm uses relative URLs,** so it only works in the browser. Server
components call `db/queries` functions directly instead (see
`src/app/embed/[slug]/page.tsx`).

**Not everything is switchable.** These run only as guarded server actions:
tags (`actions/tags.ts`), bill assignment (`actions/bill-assignment.ts`),
scraper and LLM triggers (`actions/scraper.ts`), and the admin dashboard
(`actions/admin.ts`, used through React Query hooks in
`src/hooks/use-query-admin.tsx`).

**Legacy routes to know about.** Some routes predate these rules and are not a
pattern to copy:

- `api/bills/[id]/tags/route.ts` duplicates the tag actions with inline
  queries and its own `requireAdmin`. No client code calls it, but it is live,
  so change its guard whenever tag permissions change.
- `api/bills/nickname/route.ts` is the only writer of `user_bill_preferences`.
  Nothing calls it and nothing reads the table.
- `api/bills/[id]/route.ts` and `api/proposals/route.ts` hand-roll the
  cookie → session → membership sequence instead of using a guard.

For a new mutation, prefer a dedicated route (like `api/bills/track`) over
adding a case to the `action` switch in `PATCH /api/bills/[id]`.

### Why `db/queries` must never be `'use server'`

Functions in `src/db/queries/*`, `src/services/*` and `src/lib/auth/session.ts`
take ids such as `userId` and `tenantId` from the caller and do no
authorization of their own. Marking such a file `'use server'` would turn each
function into an endpoint any browser could call with any id. Clients reach
them only through a guarded action or route. If a client component imports
`db/queries`, `pnpm build` fails because `pg` cannot be bundled for the
browser. That failure is the safety net, so do not work around it.

## Authentication and authorization

### Finishing what someone started

A signed-out person who presses Track, Write testimony or Contact goes to
`/login` through `LoginLink` with an `intent` (`lib/auth/login-intent.ts`). It is
kept in sessionStorage for an hour, so it survives Google sign-in. The login page
names the bill, and `FinishAfterLogin` (root layout) then tracks it. Never put a
"track" intent in the URL: a crafted login link would change someone's board.

### Sessions

```
POST /api/auth/login
   │  authenticateUser(identifier, password)       src/lib/auth/session.ts
   │    find the user by email or username, bcrypt-compare,
   │    require account_status 'active' (unverified accounts are not active)
   ▼
createSession(userId)
   │  random token → SHA-256 → stored in sessions.session_token
   │  expires in 7 days
   ▼
Set-Cookie: the raw token, HttpOnly (+ Secure in prod)              src/lib/auth/cookies.ts
```

Each later request sends the cookie. `validateSession` hashes it and looks up
an unexpired row. Google sign-in (`/api/auth/[provider]`) ends at the same
`createSession`.

The root layout calls `getInitialAuth()` on the server, so the first paint
already knows who the user is and `AuthContext` starts populated.

### Guards

Routes and actions authorize through `@/lib/auth/auth-guards`. Each guard has
`.fromRequest(request, …)` for routes and `.fromAction(…)` for actions.

| Guard | Passes when |
|---|---|
| `requireSession` | The caller is signed in |
| `optionalSession` | Always. Returns `{ user: null }` when signed out. For endpoints with a public branch |
| `requireMembership(tenantId)` | Signed in and a member of that tenant. Returns `orgRole` |
| `requireAdmin(tenantId?)` | An admin of that tenant, or with no tenant, a legacy global admin |
| `requireSysadmin` | `user.system_role` is `sysadmin`. 401 when signed out, 403 otherwise |

Guards throw an `ApiError` (`@/lib/core/errors`). Routes turn it into a
response; actions let it propagate, and the caller sees a thrown error. Signed
out is 401 and a non-member is 403. A member who is not an admin gets **401**
from `requireAdmin`, not 403.

`requireSession` takes no tenant and `requireMembership` requires one. An
operation that works with or without an organization composes them, and takes
the user id from the session, never from the caller:

```typescript
const { user } = await requireSession.fromAction();
if (tenantId) await requireMembership.fromAction(tenantId);
await trackBillById(user.id, billId, tenantId);
```

`requireAdmin` called with a missing `tenantId` falls back to the legacy
global-admin check. A tenant-scoped admin action must reject a missing
`tenantId` before calling it.

```typescript
export async function GET(request: NextRequest) {
  try {
    const { user } = await optionalSession.fromRequest(request);
    const bills = user
      ? await getUserTrackedBills(user.id, showArchived, true, tenantId)   // @/db/queries/bills-read
      : await getAllFoodRelatedBills(showArchived, true, tenantId);
    return NextResponse.json({ bills });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
```

Never re-implement the cookie → session → membership sequence inline.

A guard answers "is this caller allowed in this tenant". It does not check that
the row being changed belongs to that tenant. A query that takes both a
`tenantId` and a row id (a tag, a proposal, a bill assignment) must filter on
both, or a member of one organization can act on another's rows. The same
goes for the bill: `bulkUpdateBillTags` checks that each bill is on the
organization's board, while single-bill `updateBillTags` only checks that the
bill exists.

Because tests are pure-only, a guard choice has no automated test. Put the
rule itself in a pure helper in `src/lib/auth/permissions.ts`, use it from both
the server entry point and the UI, test it in `__tests__/permissions.test.ts`,
and cover cross-tenant cases in the PR's QA steps.

### Roles

There are three role systems. The first two are current.

| Field | Values | Meaning |
|---|---|---|
| `user.system_role` | `sysadmin`, `user` | Platform-wide. Sysadmins see `/analytics` |
| `members.org_role` | `admin`, `worker` | Per organization. Admins commit statuses, manage members, assign bills |
| `user.role` (legacy) | `admin`, `supervisor`, `intern`, `user` | From before multi-tenancy. Still read by `requireAdmin` without a tenant, by `permissions.ts`, and by the supervisor dashboard |

[`docs/logic/board-population/role-views.md`](../logic/board-population/role-views.md)
lists what each kind of user can see and do.

### Invites

During the beta an invite is the only way to a new account. The register route
(403) and the Google callback (`authError=signup_closed`) both refuse to create
one without a valid invite, and existing accounts sign in as before.
`OPEN_SIGN_UP=true` turns this off (`lib/auth/sign-up.ts`).

1. An admin posts to `/api/tenants/[id]/invite`. That creates an
   `invite_tokens` row and emails a link.
2. The recipient opens `/register?invite=TOKEN`.
3. Registration claims the token atomically
   (`UPDATE … WHERE status = 'pending' RETURNING …`), checks that the email
   matches, then creates the user and the membership.
4. If the invited email already has an account, `/api/invites/validate` says
   so (`accountExists`) and the register page forwards to `/invite/TOKEN`
   instead (its "Log in" link also returns there). That page sends a
   signed-out user to log in and back, then accepts the invite for the
   signed-in user (`data.auth.acceptInvite`, `acceptInviteForUser` in
   `db/queries/tenants.ts`). Re-opening an invite they already used lands them
   in the org too. Google sign-in from the register page still redeems the
   invite in the OAuth callback.
5. Independently of the link, a signed-in user with a **verified** email and
   an open invite to it sees it in the account menu (unverified accounts
   don't: registration signs in before verification, so finding invites by
   address needs proof of the mailbox) (a dot on the avatar, Join / Decline) and
   once per session as a toast (`hooks/use-pending-invites.tsx`,
   `data.auth.pendingInvites` / `declineInvite`). Declining sets the invite's
   status to `declined`.
6. Every join finishes with `openJoinedOrg` (`lib/tenants/join-org.ts`): it
   saves the org as the active one and reloads into `/tracker`, where the
   board opens on All Bills. A full reload, so no state from before the join
   survives. Invite emails match case-insensitively.

## Multi-tenancy

An organization is a row in `tenants`. Users join through `members`.

- **Bills are global.** Organizations relate to them through `user_bills`
  (who tracks what) and `org_bills` (that organization's status for the bill).
- **Tags are tenant-scoped.** The same bill can carry different tags in
  different organizations.
- **Proposals, testimonies, and contact logs** carry a `tenant_id` when the
  user acted for an organization.

How tenant context reaches a query:

1. Login returns the user's memberships.
2. `AuthContext` holds `activeTenant`, the organization the user is working in,
   or `null`.
3. Client calls pass `tenantId` as a parameter.
4. The route or action passes it to `requireMembership` or `requireAdmin`.
5. The query filters by `tenant_id`.

**Signed-out visitors** see food-related bills, read-only. **Signed-in users with no
organization** can track bills for themselves, but cannot change a bill's
status. **A tenant with `public_board = true`** can be browsed, followed
(`org_follows`), and embedded by non-members.

> **Gotcha: `user_bills.tenant_id` is often NULL.** Roughly two thirds of
> tracking rows have no tenant, either because they predate multi-tenancy or
> because the user has no organization. A strict `WHERE tenant_id = $1` delete
> or select silently skips them. Handle the NULL case on purpose in any
> tracking query.

The existing queries do not share one policy, so match the one your feature
sits next to:

| Query | How it treats `tenant_id` |
|---|---|
| My Bills (`getUserTrackedBills`) | Ignores it. Shows every bill the user tracks in any tenant or none |
| All Bills (`getAllTrackedBills`) | Strict: `tenant_id = $tenant` |
| Track (`trackBillById`) | Strict when in a tenant, `IS NULL` when not |
| Untrack (`untrackBill`) | `tenant_id = $tenant OR tenant_id IS NULL` |

A mutation on a card shown in My Bills should match the untrack rule, or it
updates nothing for the many cards whose row has a NULL tenant. Uniqueness is
two partial indexes (migration 000032): one row per `(user, bill, tenant)` and
one per `(user, bill)` where the tenant is NULL. So a user can hold both a
personal row and a tenant row for the same bill, and the row → `Bill` mapper
de-duplicates by bill id.

## Bill status

A bill has several status fields, and mixing them up is the most common source
of confusion.

| Field | Written by | When |
|---|---|---|
| `status_updates` rows | bill-scraper | On scrape. The raw status lines |
| `bills.current_status_string` | bill-scraper | On scrape. The latest raw line |
| `bills.ai_status` | bill-scraper; in this repo only `scripts/cleanup-session-statuses.ts` (archived rows) | On scrape. NULL for many bills |
| `org_bills.bill_status` | `updateBillStatus` (an org admin moves the bill); seeded when a bill is first tracked or assigned | Only when someone in the org acts |
| `bills.bill_status` (public) | `recomputeDerivedStatus()`; also the no-tenant branch of `updateBillStatus`, `scripts/reclassify-dead-bills.ts` and `scripts/cleanup-session-statuses.ts` | See below |
| `bills.dead` | `scripts/update-dead-flags.ts`, `scripts/reclassify-dead-bills.ts`, `scripts/cleanup-session-statuses.ts` | Only when someone runs the script |
| `bills.current_committee` | `recomputeCurrentCommittee` in `db/queries/legislator-links.ts` | After any status change made in this app, and from the dead-flag sweep and backfill scripts |
| `bills.archived` | Migration `000040_archive_2026_bills` (2025 was set by hand) | Once per session, when the Legislature stops serving it. Archived bills can't be scraped: the Refresh button is disabled, column refresh skips them, and bill-scraper answers 409 |

Whether bill-scraper also writes `bills.bill_status`, `dead` or `archived`
cannot be seen from this repository. Check that repo before assuming.

Three behaviors follow from this table and explain most "wrong status" reports:

- **An organization's status is a snapshot.** The board shows
  `org_bills.bill_status` when the org has one and the public status otherwise
  (`bill-mappers.ts`). The org's value is seeded once and then moves only when
  an org admin moves it. It does not follow the Legislature. An org board that
  lags the public board is expected.
- **The public status is recomputed in one place only:** the tenant branch of
  `updateBillStatus` (`db/queries/bills-write.ts`). Nothing in this repo
  recomputes it when the scraper changes `ai_status`, or when an org removes a
  bill and its `org_bills` row is deleted.
- **The failed flag is not live.** `bills.dead` changes only when the sweep
  script is run by hand; nothing schedules it. The sweep judges the bill by
  its public status, for the session year in the deadlines file only. The
  card's failed marker reads `bills.dead`, while the "Why?" popover re-runs
  `isBillDead` with the org's status, so the two can disagree.

When seeding an organization's status for a newly tracked bill, start from
`bills.bill_status`, not `ai_status`, because `ai_status` is NULL for most real
bills. (`db/queries/bill-assignment.ts` still seeds from `ai_status`.)

### The derived public status

`deriveBillStatus(aiStatus, orgStatuses)` in `src/lib/bills/derived-status.ts`
is a pure function:

1. No org statuses → return the AI status.
2. The AI status is the **floor**, since it comes from official records.
3. The org **consensus** is the mode of the org statuses, or the median
   pipeline index when there is no clear mode.
4. Consensus behind the floor → return the AI status (the orgs are stale).
5. Otherwise → return the consensus (the orgs have fresher information).

Deferred statuses such as `deferred1` are not board columns. `EXTENDED_INDEX`
maps them to a pipeline position so they compare correctly.

The function that reads the inputs and writes `bills.bill_status`,
`recomputeDerivedStatus()`, is in `src/db/queries/derived-status.ts`. Keeping
it apart leaves the algorithm pure and unit-tested
(`__tests__/derived-status.test.ts`).

### Failed ("dead") bills

`src/lib/bills/dead-bill.ts` decides whether a bill has failed, from its
committee referrals, its status lines, and the session deadlines in
`src/data/session-deadlines-<year>.json`. `dead-bill-explanation.ts` turns the
result into the plain-language reason shown on the card.
`scripts/update-dead-flags.ts --year <year>` is the sweep that writes
`bills.dead` for one session, using that year's deadlines file. It is run by
hand. An enacted bill (`governorSigns`, `lawWithoutSignature`) is never failed.

Cleaning up a session after it ends (all from `status_updates`, no
re-scraping; each is a dry run unless given `--apply`, and saves the old values
to `scripts/backups/` first; archived rows only):

1. `scripts/cleanup-session-statuses.ts --year <year> [--org-bills]` sets the
   end-of-session status from the bill's governor-stage lines (Act,
   law without signature, veto, transmitted) into `ai_status`, recomputes
   `bill_status`, clears `dead` on enacted bills, and sets it on bills whose
   lines stop at "transmitted to Governor". `--org-bills` also
   overwrites every org's `org_bills` status for those bills.
2. `scripts/rebuild-session-committees.ts --year <year>` rewrites
   `committee_assignment` from the latest "Referred to" / "Re-referred to" line.
3. `scripts/update-dead-flags.ts --year <year>` re-runs the dead sweep.

The line parsing is in `src/lib/bills/status-lines.ts`.

### Companion bills

A measure is often introduced in both chambers as a companion pair (HB123 / SB456).
Usually one advances and the other misses a deadline, so `bills.dead` (which is per
bill number) is set on the stalled twin even while the measure keeps moving.

`bill-scraper` saves each bill's Capitol companions into `bills.companions`
(`[{bill_number, year}]`; backfill with `npm run backfill:companions` there).
`getCompanions()` in `src/db/queries/companions.ts`, called from
`getAdditionalBillData`, `getBillDetails`, `searchBills` and the recommendations query,
gives every bill that has one its companion, alive or dead: a live one if any, else a
dead one. Pairing is symmetric (either bill may list the
other), because a stalled bill may never be re-scraped. The pure pairing is in
`src/lib/bills/companions.ts`. The result rides on the client `Bill` as `companion`.

- **Any pair:** cards, spreadsheet rows and the details header show `CompanionBadge`, a
  neutral "Companion: SB 456" chip that explains the pair and links to the other bill.
- **Bill dead, companion alive (or became law):** the card gets a yellow wash and `CompanionChip`,
  a yellow "Moving as SB 456 | Info ›" pill, instead of the red Failed pill and the badge. Its popover
  explains what a companion bill is, links to it, and on own boards offers "Track SB 456".
- **Both twins dead:** the card stays Failed, and the Failed popover names the companion
  and links to it.

Find Bills' "Has a companion bill" filter uses `hasCompanionExpr` (same file), the SQL
version of `isPair()`, so it returns exactly the bills whose cards show a companion.

This is display only: `dead`, `bill_status` and `org_bills` are untouched.

### The in-app classifier

`classifyStatusWithLLM` in `src/services/llm.ts` classifies a bill from its ten
most recent status lines. It has deterministic guards around the model: the
crossover check is computed in code, and a status can never move backward. It
is reachable through `classifyStatusAction` and the board's "update column"
button (`components/llm/`). It persists nothing: the result goes into client
state as a suggestion. It is separate from whatever the scraper uses to set
`ai_status`. The older flow where the app stored an AI suggestion for an admin to
accept or reject is no longer a live path, although `use-llm-suggestions.ts`
and the `acceptLLMChange` family in `BillsContext` remain in the code.

## Client-side state

Providers are mounted in `src/app/layout.tsx` through
`src/lib/core/providers.tsx`.

**AuthContext** (`hooks/contexts/auth-context.tsx`):

```
user, loading, checkSession
memberships, activeTenant, setActiveTenant
isPublicUser                      true when there is no active organization
login, logout, register, updateProfile
preferences, updatePreferences    includes ai_opt_in; the client-side AI check reads this
```

**BillsContext** (`hooks/contexts/bills-context.tsx`): the bills for the
current view and everything that changes them.

```
bills, loadingBills            the current list
viewMode, toggleViewMode       'my-bills' or 'all-bills' ("Tracked by"): one choice for the tracker
                               and Take Action, kept on the device; always 'my-bills' without an org
showArchived, toggleShowArchived
refreshBills, resetBills
addBill, updateBill, removeBill            local updates after a mutation
testimonyStatuses, teamTestimony,          your testimony per bill, for its current hearing; teammates' (who submitted / is drafting)
refreshTestimonyStatuses
```

**KanbanBoardContext** (`hooks/contexts/kanban-board-context.tsx`): UI state
for the tracker.

```
view            'kanban' | 'spreadsheet' | 'calendar' | 'admin' | 'supervisor'
columnView      'detailed' | 'simplified'
searchQuery, selectedTagIds, selectedYears, deadFilter
```

**Community** has no context: `hooks/use-community.ts` loads the list with React Query, keeps its order
still while the page is open, and marks a bill as on your board when it is tracked anywhere.
**CommitteeNamesContext** maps committee acronyms to names.

Other server data uses one of two patterns. Search, tracking and the admin
dashboard use TanStack React Query hooks in `src/hooks/`. Testimonies and
legislator contacts use module-level stores built on `useSyncExternalStore`
(`use-testimonies.ts`, `use-contacts.ts`), shared by the header badges and the
views. After a mutation, refresh them with `invalidateTestimonies()` or
`invalidateContacts()`.

## The Kanban board

Columns are defined in `src/lib/bills/kanban-columns.ts`:

- `KANBAN_COLUMNS` is the detailed layout, one column per stage. A column's
  `id` is a `BillStatus` value such as `introduced` or `crossoverWaiting1`.
- `SIMPLIFIED_COLUMNS` is the collapsed layout. `STATUS_TO_SIMPLIFIED` maps
  each status to its simplified column.
- `COLUMN_DESCRIPTIONS` holds the plain-language help for each column.
- The user's choice is saved in `user_preferences.kanban_detailed_view`.

Only org admins can drag, and only in the detailed layout
(`components/kanban/kanban-board.tsx`, gated by `canCommitStatus`):

| Who | Result |
|---|---|
| Org admin | `data.bills.updateStatus` writes `org_bills`, then the public status is recomputed |
| Org worker | Cannot change status |
| Signed-in user with no organization | Cannot change status |
| Signed out | The board is read-only |

The server holds the same rule: `updateBillStatusAction` and
`PATCH /api/bills/[id]` refuse anyone who is not an admin of the organization.

Things to know before changing a card:

- **Order within a column** is an inline sort in `kanban-board.tsx`: live bills
  first, then newest status update. It is not in `src/lib/`, so it has no
  test. Extract it to `src/lib/bills/` before changing it.
- **`KanbanCard` is memoized with a hand-written `arePropsEqual`.** A new
  `Bill` field does not re-render the card until it is added there.
- **The card is reused on read-only Community boards.** Controls are gated by
  `cardVisibility()` in `src/lib/bills/board-display.ts`.

The same bills can be shown as a spreadsheet (`kanban-spreadsheet.tsx`, sorted by
`lib/bills/table-order.ts`; what each bill needs next comes from `lib/bills/next-step.ts`,
which the cards use too, as does the message after tracking, `lib/bills/track-target.ts`) or a calendar of hearings and deadlines (`components/calendar/calendar-view.tsx`).

## Feature areas

Where each feature lives. Start from the component folder, follow its `data.*`
calls to the query file.

| Feature | UI | Pure logic | Queries |
|---|---|---|---|
| Find Bills (search) | `components/search/` | `lib/bills/bill-search.ts`, `search-params.ts`, `bill-filters.ts` | `bills-read.ts` (full-text plus trigram search, keyset pagination) |
| Recommended bills | `components/recommendations/` | `lib/bills/recommendation-*.ts`, `lib/recommendations/` | `recommendations.ts`, `user-preferences.ts` |
| Tracking | `hooks/use-track*.ts`, `components/kanban/track-bill-dialog.tsx` | `lib/bills/track-bill-links.ts` | `bills-write.ts` |
| Board | `components/kanban/` | `lib/bills/kanban-columns.ts`, `board-display.ts`, `*-stages.ts` | `bills-read.ts`, `bills-write.ts` |
| Bill dialog | `components/kanban/bill-details-dialog.tsx` (loading and state), `components/bill-dialog/` (frame, header, the three tabs) | `lib/bills/bill-status-line.ts`, `what-to-do.ts`, `bill-briefing-facts.ts`, `bill-standing.ts`, `lib/glossary/` | `bills-read.ts` |
| Bill comments / notes (dialog Comments tab) | `components/bill-dialog/comments-tab.tsx` | `lib/comments/bill-comments.ts` | `bill-comments.ts` |
| "New" marks, counts and filter on the board | `components/kanban/kanban-card.tsx`, `phase-bar.tsx`, `kanban-header.tsx`, `hooks/bills/use-bill-views.ts` (what was seen), `use-new-bills.ts` (what is new, the filter) | `lib/bills/bill-views.ts` | `bill-views.ts` |
| Where you stand on a bill | `components/bills/position-picker.tsx` (bill details, contact page, testimony writer), `hooks/use-positions.ts` | `lib/testimony/positions.ts`, `lib/legislators/contact-ask.ts` (the ask and the letter for each side) | `bill-positions.ts`; `testimony.ts` saves a side changed in the writer |
| Notifications (avatar menu, comment emails) | `components/auth/user-menu.tsx`, `hooks/use-notifications.tsx`, `services/comment-notifications.ts` | `lib/notifications/notification-text.ts`, `lib/bills/bill-dialog-url.ts` (`billTab`, `billOrg`) | `notifications.ts` |
| Versions and reports | `components/bill-dialog/versions-tab.tsx` | `lib/versions/` (`document-timeline.ts` pairs each report with the draft it made), `services/bill-diff.ts`, `services/bill-html.ts` | `bills-read.ts` |
| AI summaries (report and bill summaries are saved and shared; summaries of changes are not saved) | `components/bill-dialog/summary.tsx` | `lib/ai/summary-prompts.ts`, `services/llm.ts` | `summaries.ts` |
| Testimony | `components/testimony/`, `app/bills/[id]/testimony/` | `lib/testimony/`, `lib/testimony-export/` | `testimony.ts` |
| Contact legislators | `components/take-action/`, `app/bills/[id]/contact/` | `lib/legislators/` | `legislators.ts`, `committee-chairs.ts`, `conferees.ts`, `legislator-contacts.ts` |
| Calendar | `components/calendar/` | `lib/calendar/bill-milestones.ts`, `lib/testimony/hearing-schedule.ts` | `calendar.ts` |
| Community boards and embed | `components/boards/` | `lib/boards/` | `community.ts`, `org-board.ts`, `tenants.ts` |
| Tags | `components/tags/` | | `tags.ts` |
| Companion bills | `components/kanban/companion-chip.tsx` | `lib/bills/companions.ts` | `companions.ts` |
| Org admin and assignment | `components/admin/`, `components/supervisor/` | `lib/auth/permissions.ts`, `lib/tenants/org-people.ts` | `admin.ts`, `bill-assignment.ts`, `access.ts` |
| Navigation (tabs, header, mobile bar) | `components/main/`, section subnavs | `lib/take-action/routes.ts`, `lib/boards/board-routes.ts` | |
| Auth, profile, settings | `components/auth/`, `components/settings/` | `lib/auth/` | `users.ts`, `password-reset.ts`, `user-preferences.ts` |
| Onboarding tours and guide | `components/tour/`, `app/(main)/guide/`, `components/learn/` | `lib/tour/` | |
| Usage analytics | `components/analytics/` | `lib/analytics/` | `usage-events.ts`, `analytics.ts` |

Things worth knowing about a few of these:

- **Testimony** is stored as Tiptap JSON. A user may write one testimony per
  hearing round of a bill (each committee in each chamber, and conference), so
  `testimonies` is unique on user, bill, chamber, and committee.
  `lib/testimony-export/` is the only code that walks a Tiptap document.
  Testimony written while an org is active is shared with that org: every
  member can read it (it shows in Take Action → Drafts and Submitted with a
  "Kai is drafting" / "Submitted by Kai" pill, and `?t=` in the writer opens
  it read-only), and org admins can edit it and mark it submitted.
  Only the author can delete it. The rule is `testimonyAccess` in
  `lib/testimony/testimony-access.ts`; the queries take an org context
  (`{ tenantId, orgRole }`) that callers get from `requireMembership`.
  The body is encrypted at rest, drafts and submitted alike (AES-256-GCM, key
  `TESTIMONY_ENCRYPTION_KEY`, `lib/testimony/testimony-crypto.ts`);
  `db/queries/testimony.ts` seals and opens it, so read `content_json` only through those queries.
- **Committee order matters.** In `bills.committee_assignment` the first
  committee listed hears the bill first. The current committee is the earliest
  one the bill has not cleared; it is cached in `bills.current_committee`.
- **Hearings are parsed, not fetched.** The app never calls the Capitol API.
  Hearing dates are regex-parsed from scraped status text by
  `lib/testimony/hearing-schedule.ts`, and reach the client through
  `data.calendar.getUpdates` and `data.testimony.prospects` (which leaves out
  bills the user already has testimony for).
- **AI summaries** (`actions/summaries.ts`, `db/queries/summaries.ts`,
  `services/llm.ts`):
  - Consent is checked on the server by `requireAiOptIn()`, which reads
    `user_preferences.ai_opt_in`. Never trust a client flag.
  - A summary is cached when `ai_summary IS NOT NULL`. The prompt version is
    provenance, not a cache key; to regenerate, clear `ai_summary`.
  - Version-difference summaries are never stored.
  - The limit is 5 per minute per document, not per user.
  - The model name comes from `VLLM` or `LLM`. With neither set, no summary is
    generated.
  - The summarize route calls the action instead of repeating its logic.
- **Tags** are admin-gated in the UI by inline `activeTenant?.orgRole ===
  'admin'` checks in `tag-selector.tsx`, `card-tag-selector.tsx`,
  `tag-filter-list.tsx` and `kanban-header.tsx`, not by a helper in
  `permissions.ts`. The management panel mixes create, rename and delete
  behind the one check.
- **Analytics is aggregate only.** `usage_events` stores no IP addresses or
  user agents, and the dashboard never shows one person's activity. Events
  arrive at `POST /api/events` by `sendBeacon`, which always answers 204.
- **Rate limiting** is an in-memory fixed window (`lib/core/ratelimit-memory.ts`),
  so limits are per server process.
- **Error tracking** sends crashes to Better Stack through the Sentry SDK. It is
  off unless `NEXT_PUBLIC_SENTRY_DSN` is set (a build-time value, like every
  `NEXT_PUBLIC_*`).
  - Server: `src/instrumentation.ts` reports uncaught request errors and every
    `console.error`, because routes and actions catch their own errors, log
    them and answer 500. An expected outcome (wrong password, duplicate
    sign-up) must log with `console.warn`, not `console.error`, or it is
    reported as an error.
  - Browser: `src/instrumentation-client.ts` reports uncaught errors and
    unhandled rejections; `src/app/global-error.tsx` is the crash screen.
  - Privacy: `scrubEvent` in `lib/core/error-scrub.ts` runs on every report and
    removes the user, cookies, headers, request body, query strings (invite and
    reset tokens) and email addresses. Of a `console.error` call only the
    first argument (the label) is sent; plain values logged after it are
    dropped, so write `console.error('Label:', value)` and never build personal
    data into the label itself. The exception is an `Error` object: when one is
    logged, its type, message and stack trace are sent (emails redacted),
    because the message is what makes the report usable. So never put personal
    data in an error message you throw, and be aware that database and upstream
    errors are sent with whatever text they carry. Tracing and session replay
    are off.
  - Each report is labelled with the hostname of `NEXT_PUBLIC_APP_URL`, which
    is how production and dev are told apart.
- **Health check.** `GET /api/health` is public and unauthenticated, for uptime
  monitors. It runs one cheap query (`pingDatabase` in `db/queries/health.ts`)
  and answers 200 `{ status: 'ok', database: 'ok' }`, or 503 when Postgres is
  unreachable or slower than 5 seconds. It reports nothing else by design.

The dated design documents in `docs/superpowers/specs/` record why each feature
was built the way it was. They describe the plan at the time, not necessarily
the code today.

## Data model

29 tables. [`docs/db/schema.md`](../db/schema.md) documents every column, and
`src/db/types.ts` is the generated source of truth.

```
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│   tenants    │◄─────│   members    │─────►│    "user"    │
│   (orgs)     │      │   org_role   │      │ system_role  │
└──────┬───────┘      └──────────────┘      └──────┬───────┘
       │  org_bills (per-org status)               │  auth_key, sessions
       │  tags → bill_tags                         │  user_preferences
       │  invite_tokens, org_follows               │  password_reset_tokens
       ▼                                           ▼
┌──────────────┐        user_bills: who tracks which bill,
│    bills     │◄────── for which tenant (tenant_id often NULL)
│  ai_status   │
│  bill_status │
│  dead        │
└──────┬───────┘
       ├──► status_updates        raw status lines
       ├──► bill_versions         HD1, SD2, … with optional AI summaries
       ├──► committee_reports     with optional AI summaries
       ├──► bill_introducers ───► legislators
       ├──► pending_proposals     retired: old worker status requests
       ├──► testimonies           Tiptap drafts, one per hearing round
       ├──► legislator_contacts   outreach log
       ├──► bill_comments         org comment threads / personal notes
       └──► notifications         per-recipient alerts (avatar menu + email)

legislators ──< committee_chairs >── committees
usage_events                         product analytics, aggregate only
```

## Patterns you will see everywhere

**Kysely queries, typed from the schema.** No raw SQL strings and no ORM.

```typescript
const bill = await db
  .selectFrom('bills')
  .select(['id', 'bill_number', 'bill_title'])
  .where('id', '=', billId)
  .executeTakeFirst();
```

**Zod at the boundary.** Schemas live with their domain, for example
`src/lib/auth/validators.ts`.

```typescript
const parsed = loginSchema.safeParse(body);
if (!parsed.success) {
  const message = parsed.error.issues.map((i) => i.message).join(', ');
  return NextResponse.json({ error: message }, { status: 400 });
}
```

**Typed errors.** Throw a member of `Errors` from `@/lib/core/errors`
(`Errors.UNAUTHORIZED`, `Errors.FORBIDDEN`, `Errors.NOT_A_MEMBER`, …). Each is
an `ApiError` with a `statusCode`, which routes map to the HTTP response.

**`'use server'` files export only async functions at runtime.** No
`export *`, no re-exports, no constants. (Parameter interfaces are exported
from some action files and are fine, since types are erased.) Shared types and mappers go in plain modules such
as `db/queries/bill-mappers.ts`. `tsc` does not catch a violation; `pnpm build`
does.

**Deep imports.** `@/lib/bills/kanban-columns`, never `@/lib`. There are no
barrel files in `src/lib/`, which keeps dependencies visible and bundles small.

**`useSearchParams` needs a `<Suspense>` boundary** in the App Router. See
`src/app/register/` and `src/app/(main)/find-bills/page.tsx`.

## Common tasks

### Add a data operation the client can call

1. Write the query function in `src/db/queries/<domain>.ts`. It takes ids as
   arguments and does no auth.
2. Add a server action in `src/app/actions/<domain>.ts` that calls a guard,
   then the query.
3. Add or extend a route in `src/app/api/` that calls the same guard and the
   same query.
4. In `src/lib/data-client/<domain>.client.ts`, write the fetch wrapper and
   register `{ action, fetch }` in that domain's `defineClient(...)`.
5. Call `data.<domain>.<op>()` from the component or hook.

For a new domain, also add its client to `src/lib/data-client/index.ts`.

When the action holds logic beyond "guard, then query" (consent checks,
inference), have the route call the action so that logic exists once.

Parameter interfaces may be exported from an action file and imported by the
data-client, as `actions/bills.ts` does; they are erased at compile time.

### Add a field to an existing operation

Adding the column is not enough. Check each layer, because several of them
list fields explicitly and silently drop an unknown one:

1. The type in `src/types/`.
2. The query's `select` and, for updates, its field whitelist. For example
   `updateUserPreferences` in `src/db/queries/user-preferences.ts` ignores keys
   it does not name.
3. Defaults, where they exist (`DEFAULT_PREFERENCES` in
   `src/lib/core/preferences.ts`).
4. The mapper, for bill fields (`src/db/queries/bill-mappers.ts`).
5. The matching test in `src/lib/__tests__/`.

A query file is not always named after its data-client domain:
`data.preferences` is backed by `user-preferences.ts`, `data.boards` by
`org-board.ts` and `tenants.ts`.

### Add a per-user action on a bill

Use track and untrack as the model (`actions/bills.ts`,
`db/queries/bills-write.ts`), not the nickname route.

1. Guard with `requireSession`, then `requireMembership` when a `tenantId` is
   passed. Take the user id from the session.
2. Pick the tenant predicate on purpose, using the table under Multi-tenancy.
3. To show the result on a card, add the field to the read query and to
   `bill-mappers.ts`, then to `arePropsEqual` in `kanban-card.tsx`.
4. Gate the control with `cardVisibility()`.

### Add a table or column

1. `pnpm migrate:create <name>`
2. Write `src/db/migrations/<n>_<name>.up.sql` and the matching `.down.sql`.
3. `pnpm migrate:up l`
4. `pnpm codegen`, and commit the updated `src/db/types.ts`.
5. Update [`docs/db/schema.md`](../db/schema.md).

See the [migration guide](../db/migration-guide.md).

### Add pure logic with a test

1. Put the function in `src/lib/<domain>/<name>.ts`. No `db` import, no fetch.
2. Add `src/lib/__tests__/<name>.test.ts`.
3. `pnpm test`

### Add a page

Create `src/app/(main)/<route>/page.tsx` to get the shared header. Fetch on the
client through `data.*`, or in a server component by calling a `db/queries`
function directly after checking `auth()`.

### Add a tab or navigation destination

Navigation has three levels, and each is defined in one place:

| Level | Example | Defined in |
|---|---|---|
| Main tabs (header on desktop, bottom bar on mobile) | Find Bills, Your Tracker, Take Action, Community | `NAV_ITEMS` in `src/components/main/header-nav.tsx`. `bottom-tab-bar.tsx` reads the same list |
| Section tabs | Take Action → Testimony, Contact legislators | The section's subnav: `components/take-action/take-action-subnav.tsx`, `components/boards/active-boards-subnav.tsx` |
| Filters inside a tab | Testimony → To write, Drafts, Submitted | The view component, with one thin page per filter |

To add a tab:

1. Add the URL as a constant in the section's routes module
   (`src/lib/take-action/routes.ts`, `src/lib/boards/board-routes.ts`).
   Components import the constant and never hard-code the path. Extend the
   module's test (`__tests__/take-action-routes.test.ts`,
   `board-routes.test.ts`).
2. Add the page under `src/app/(main)/`. Keep it thin: render a shared view
   component and pass it a prop.
3. Add an entry to the nav list for that level (the table above). A section
   tab entry needs `href`, `label`, `icon`, `count` and `countLabel`, because
   the mobile header renders icon-only tabs with the count.
4. If rows should open a bill, render `<UrlBillDetailsDialog />` in the view.
5. If the tab needs data that no existing `data.*` call returns, follow "Add a
   data operation" above.

Page-view analytics and the welcome tour need no change for a section tab.
`components/main/mobile-hamburger-menu.tsx` is imported nowhere; ignore it.

### Add an analytics event

- **Client event:** add the name to `CLIENT_EVENTS` in
  `src/lib/analytics/events.ts`, a label to `EVENT_LABELS` in `features.ts`,
  and fire it with `useTrack()` (`src/hooks/use-track.ts`).
- **Server event** (one the client cannot be trusted to report): also add the
  name to the union accepted by `logEvent` in `src/db/queries/usage-events.ts`
  and to the event filter in `src/db/queries/analytics.ts`, which lists the
  server events by hand.

### Add a bill status

The status list and its order are repeated in many places. A new value needs
all of them, plus a change in bill-scraper if it should ever be assigned
automatically:

- The Postgres enum `bill_status` (created in migration 000013 and never
  altered since; see "Changing an enum" in the migration guide), then
  `pnpm codegen`.
- `src/lib/bills/kanban-columns.ts`: `KANBAN_COLUMNS` (its array order **is**
  the pipeline index), `SIMPLIFIED_COLUMNS`, `STATUS_TO_SIMPLIFIED`,
  `COLUMN_DESCRIPTIONS`, `getLegislativePhase` (board tints and status
  chips) and `COLUMN_STEP_NAMES` (column headers). `updateBillStatus` rejects any id not in
  `KANBAN_COLUMNS`.
- `src/lib/bills/derived-status.ts`: `EXTENDED_INDEX` has hard-coded fallback
  indexes.
- `src/lib/bills/dead-bill.ts`: `isPreCrossover` is a deny-list, so an unlisted
  late-stage status counts as pre-crossover. Also the minimum-status checks.
- `src/lib/bills/progress-stages.ts`, `stage-track.ts` (the dialog's sectioned
  stage bar), `detailed-stages.ts`, `bill-standing.ts`.
- `src/lib/testimony/testimony-round.ts`, `conferees.ts`.
- `src/components/search/status-chip-classes.ts`,
  `src/components/kanban/kanban-column.tsx`, `kanban-board.tsx`.
- The classifier prompt and `mapToColumnID` in `src/services/llm.ts`.
- `scripts/reclassify-dead-bills.ts`, and the enum list in `docs/db/schema.md`.

`grep -rl passedCommittees src scripts` finds every file that names statuses.

### Start a new legislative session

Session years are hard-coded. For a new year, change all of:

- `LIVE_SESSION_YEARS` in `src/lib/bills/search-params.ts` and its test.
  `SESSION_YEARS` (search intro), `RECOMMENDATION_YEARS` (live + past, newest
  ranked first) and `isPastSessionYear` (the "Past session" chip on cards, the
  recommendations list and the bill dialog) in `src/lib/bills/session-years.ts`
  follow it.
- `PAST_SESSION_YEARS` in `src/lib/bills/search-params.ts` (add the year that just
  ended; it is offered unticked in the Find Bills session filter).
- Archive the year that ended with a data migration, like `000040_archive_2026_bills`
  (and `000041` for its `current_committee`): the Legislature stops serving it.
- A new `src/data/session-deadlines-<year>.json`, generated from the
  Legislature's calendar PDF by `scripts/parse-session-calendar.ts`, and its
  import in the `CALENDARS` list in `src/lib/testimony/session-deadlines.ts`. UI
  code reads a bill's calendar with `deadlinesForYear(bill.year)` (so a 2025 bill
  is explained against 2025 dates); the newest year listed is the current session.
- The deadlines import in `scripts/check-bill-dead.ts` and `scripts/evaluate/evaluate-dead-bill.ts`.

Two traps. A bill whose year has no calendar file (today, the 2027 simulation
bills) falls back to the newest calendar, so add the file before that year's
bills need real dates. And **2027 is already in use**: `LIVE_SESSION_YEARS` is `[2027, 2026]` because 2027
holds the user-testing simulation session
(`docs/superpowers/specs/2026-08-26-sim-2027-user-testing-design.md`). Real 2027
bills would collide with those rows, so the simulation data has to be dealt
with first.

If you rename or move a URL, add a redirect in `next.config.ts` so old links
keep working.

### Add a component

Put it under the matching folder in `src/components/`. Build from the
primitives in `src/components/ui/`. Read auth from `useAuth()`, bills from
`useBills()`, and notify with `useToast()`.

UI conventions that are easy to break:

- **Light theme only.**
- **Mobile is below 768px** (Tailwind `md`, and `useIsMobile()`). Check every
  change at about 375px and 1280px wide, signed in, on `localhost:9002`.
- **Layering uses named z-index tokens** from `tailwind.config.ts`
  (`z-floating`, `z-chrome`, `z-fab`, `z-overlay`, `z-tour`, `z-spotlight`) for
  anything fixed or sticky at page level. Plain `z-10` is for stacking inside
  one component.
- **The mobile bottom tab bar is fixed.** The main layout reserves its height
  with `pb-16`, so do not add your own bottom offset.
- **Show card state with an icon or chip,** not a colored left border.

### Run a one-off script

The TypeScript files in `scripts/` are maintenance and seed scripts, run with
`npx tsx scripts/<name>.ts` (`tsx` is not a dependency; `npx` fetches it). They
connect to the database in `.env` and most of them write to it. Read a script
before running it. None of them is scheduled.

### Find your way around

`graphify-out/GRAPH_REPORT.md` is a generated map of the code: clusters of
related files and the most connected modules. Coding agents query
`graphify-out/graph.json` through the graphify skill. Both are snapshots, so
check the date at the top of the report and rebuild after large changes.

## Known technical debt

1. **The build does not enforce types or lint.** `next.config.ts` sets
   `ignoreBuildErrors` and `ignoreDuringBuilds`, and ordinary pull requests
   have no CI. `pnpm typecheck` is clean today; it stays clean only if people
   run it.
2. **Three role systems.** The legacy `user.role` still drives the supervisor
   and intern dashboards and the no-tenant branch of `requireAdmin`.
3. **`user_bills.tenant_id` NULL drift**, described under Multi-tenancy.
4. **Leftover AI-suggestion code.** The accept/reject suggestion flow is dead
   but its hooks and context methods remain.
5. **Route response shapes vary** (`{ bills }`, `{ success, data }`,
   `{ error }`). The data-client hides this from callers.
6. **Not every list endpoint is paginated.** Search uses keyset pagination;
   several other lists return everything.
7. **Rate limits are in-memory**, so they reset on restart and are not shared
   across processes.
8. **Session years are hard-coded** in several files. See "Start a new
   legislative session".
9. **Retired worker proposals.** Nothing creates a `pending_proposals` row any
   more, but the table and the GET, PATCH and DELETE methods of
   `/api/proposals` remain. With no tenant, a legacy `admin` or `supervisor`
   can still approve an old row, which writes the public status directly.
10. **Dead code that still runs or misleads:** the legacy tags and nickname
    routes, `user_bill_preferences`, and `mobile-hamburger-menu.tsx`.
11. **The public status and the failed flag are not kept fresh by this app.**
    See the three behaviors under Bill status.
