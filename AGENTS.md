# Agent instructions

The rules for working in this repository are in [`CLAUDE.md`](CLAUDE.md). Read
it before changing anything. It is the single source of agent instructions, so
this file does not repeat it.

This app is the companion to a separate codebase, `bill-scraper`, which
populates the Postgres database this app reads its bill data from. This
repository does not scrape, and schema changes here can affect the scraper.
`CLAUDE.md` has the details.

Read these as the task requires:

| Task | Read |
|---|---|
| Any code change | [`CLAUDE.md`](CLAUDE.md), then [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) |
| A query, migration, or schema question | [`docs/db/schema.md`](docs/db/schema.md), [`docs/db/migration-guide.md`](docs/db/migration-guide.md), and `src/db/types.ts` (generated, authoritative) |
| Permissions or role behavior | [`docs/logic/board-population/role-views.md`](docs/logic/board-population/role-views.md) |
| Opening a pull request | [`CONTRIBUTING.md`](CONTRIBUTING.md) |
| Why a feature was built the way it was | The dated spec in `docs/superpowers/specs/` (historical, see [`docs/README.md`](docs/README.md)) |

Before you report a change as done, run `pnpm typecheck`, `pnpm test`,
`pnpm build`, and `pnpm lint`. The build ignores type errors, so
`pnpm typecheck` is the only check that catches them.

Do not run these unless the user asks for that exact command, because they
change or destroy data in whatever database `.env` points at:
`pnpm migrate:up`, `migrate:down`, `migrate:down-all`, `migrate:force`,
`pnpm codegen`, and the scripts in `scripts/`. `CLAUDE.md` explains why.
