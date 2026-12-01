# Contributing

Read [`README.md`](README.md) to get the app running and
[`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) to
learn where things go. This file covers how a change gets from your machine to
`dev`.

## Branches

- **`dev`** is the integration branch. Branch from it and open pull requests
  against it. Merging to `dev` deploys the dev site.
- **`main`** is production. It changes through a `dev` → `main` pull request,
  which a project lead opens and merges. (One exception exists today: the
  `claude-code` issue-label workflow, `.github/workflows/ticket-cc-agent.yml`,
  opens its pull requests against `main`.)

```bash
git checkout dev && git pull
git checkout -b feat/short-description
```

Name branches `<type>/<short-description>`:

| Prefix | Use for |
|---|---|
| `feat/` | New features |
| `fix/` | Bug fixes |
| `refactor/` | Restructuring with no behavior change |
| `docs/` | Documentation only |
| `ci/` | Workflow and tooling changes |
| `hotfix/` | Urgent production fixes |

## Commits

Start the message with `feat:`, `fix:`, `bug:`, `refactor:`, or `docs:`, then
say what changed. Do not add `Co-Authored-By` lines.

```
feat: let admins bulk-assign tags from the board
fix: keep tenant-less tracking rows when a bill is untracked
```

## Before you push

There is no CI on ordinary pull requests, so these checks are yours to run:

```bash
pnpm typecheck   # the build does NOT catch type errors
pnpm test        # all tests must pass
pnpm build       # catches 'use server' export mistakes and bad client imports
pnpm lint        # warnings exist today; there should be no errors
```

If you changed the database schema, also run `pnpm codegen`, commit the updated
`src/db/types.ts`, and update [`docs/db/schema.md`](docs/db/schema.md).

## Rules that reviewers will hold you to

These are explained in the architecture guide. The short version:

- **Queries go in `src/db/queries/`.** No inline `db.*` calls in a route, an
  action, or a component. Use Kysely, not raw SQL.
- **`src/lib/` has no database access.** It is pure logic, and that is what
  makes it unit-testable.
- **`src/services/` is only for third-party APIs** (OpenAI, Resend, the
  scraper, Google OAuth).
- **Client components call `data.*`** from `@/lib/data-client`, not `fetch`.
  A new operation needs a query function, a server action, a fetch wrapper,
  and a `defineClient` entry. See "Adding a data operation" in the guide.
- **Authorize with a guard** from `@/lib/auth/auth-guards`. Do not re-implement
  the cookie → session → membership check.
- **Filter by `tenant_id`** in any query that touches `user_bills`, `org_bills`,
  `tags`, `bill_tags`, or other org-owned rows.
- **A `'use server'` file exports only async functions at runtime.** No
  constants, no re-exports. (Parameter interfaces are fine; types are erased.) `db/queries/*`, `services/*` and `lib/auth/session.ts` must never
  be `'use server'`, because their functions trust caller-supplied ids.
- **Import by deep path** (`@/lib/bills/kanban-columns`). There are no barrel
  `index.ts` files in `src/lib/`.
- **Do not delete an old API route** when you add a consolidated replacement.

## Tests

Tests are pure unit tests in `src/lib/__tests__/`, one flat folder, using
Vitest (`describe` / `it` / `expect`). They cover pure functions only: no
database, no network, no mocking. If your change adds logic, put that logic in
a pure function under `src/lib/<domain>/` and test it there.

## Database changes

```bash
pnpm migrate:create add_something   # creates NNNNNN_add_something.{up,down}.sql
# write both files in src/db/migrations/
pnpm migrate:up l                   # apply, test the rollback, re-apply
pnpm codegen                        # regenerate src/db/types.ts
```

Run these only against a database that you alone use. `migrate:up l` rolls
the newest migration back and forward again, which destroys data on a shared
database. Always write a working `.down.sql`. Full details, including how to recover
from a failed migration, are in
[`docs/db/migration-guide.md`](docs/db/migration-guide.md).

## Pull requests

Open the PR against `dev`. The description needs two sections.

**Summary**: what changed and why, in a few lines. Mention any migration, new
environment variable, or new external API call.

**QA steps**: a numbered walkthrough that lets someone who has never seen the
change test it from scratch:

1. **Setup**: branch, migrations to run, env vars, seed data, and which account
   to use (signed out, signed-in user with no org, org worker, org admin).
2. **Steps**: exact pages, buttons, and inputs, in order.
3. **Expected result** after each step that matters.
4. **Edge cases**: other roles, mobile and desktop widths, empty states, error
   paths.

Example:

```markdown
## Summary
Org admins can now remove a failed bill from the whole org's board in one
step. Adds `removeBillFromOrg` to `db/queries/bills-write.ts` and exposes it
as `data.bills.removeFromOrg`. No migration.

## QA steps
1. Check out `feat/failed-bill-remove`, run `pnpm dev`, sign in as an org admin.
2. Open Your Tracker and find a card marked as failed.
3. Open the card menu and choose "Remove from board".
   Expected: a confirmation dialog names the bill and the organization.
4. Confirm.
   Expected: the card disappears and stays gone after a refresh.
5. Sign in as a worker in the same org.
   Expected: the bill is gone from their board too, and the worker has no
   "Remove from board" option on other failed cards.
```

### Review

Codex (`chatgpt-codex-connector[bot]`) reviews every PR automatically. Check each comment against the code, since it can be
wrong. Fix the real issues, reply to every comment with what you changed or why
you did not, and comment `@codex review` to ask for another pass. A 👍 reaction
from Codex means it found nothing major.

Then request review from a project lead, who merges the PR into `dev`.

### Dependency updates

Dependabot security PRs are tested, reviewed, and merged by automation. See
[`docs/playbooks/dependabot-automerge-playbook.md`](docs/playbooks/dependabot-automerge-playbook.md).
A PR labeled `needs-human` is waiting for a person.

## Working with a coding agent

[`CLAUDE.md`](CLAUDE.md) holds the rules agents follow in this repository, and
[`AGENTS.md`](AGENTS.md) points other agents at it. If you change a convention,
update `CLAUDE.md` in the same PR so agents and people stay in agreement.
