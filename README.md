# Hawaiʻi Bill Tracker

A Next.js web app for following Hawaiʻi legislation and acting on it, built by
Purple Maiʻa and Food+ Policy. People find bills, track them on a Kanban board
that mirrors the legislative pipeline, read plain-language explanations, draft
testimony, and contact legislators. Organizations get a shared board with their
own statuses, tags, and team roles.

## One half of a two-repository system

This repository is the web app. It is the companion to a second codebase,
**`bill-scraper`**, and neither is complete without the other:

- **`bill-scraper`** reads the Hawaiʻi State Legislature's website and
  populates the Postgres database: bills, status lines, bill versions,
  committee reports, legislators, and committees.
- **This app** reads that data from the same database and shows it. It does
  not scrape. What it writes is what users create: accounts, organizations,
  tracking, per-organization statuses, tags, testimony, and contact logs.

The two share one database and its schema. The migrations that define the
schema live here, in `src/db/migrations/`. The app's only direct call to the
scraper is `src/services/scraper.ts`, which asks it over HTTP
(`SCRAPER_API_URL`) to fetch or refresh a single bill.

If a bill's data looks wrong or is missing, the cause is usually in
`bill-scraper`, not here.

## Where to read next

| You want to… | Read |
|---|---|
| Understand how the code is organized and why | [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) |
| Make a change and open a PR | [`CONTRIBUTING.md`](CONTRIBUTING.md) |
| Look up a table or column | [`docs/db/schema.md`](docs/db/schema.md) |
| Write or run a migration | [`docs/db/migration-guide.md`](docs/db/migration-guide.md) |
| Know who can do what | [`docs/logic/board-population/role-views.md`](docs/logic/board-population/role-views.md) |
| See everything in `docs/` | [`docs/README.md`](docs/README.md) |
| Work here as a coding agent | [`CLAUDE.md`](CLAUDE.md) (rules) and [`AGENTS.md`](AGENTS.md) (pointer) |

## Quick start

**You need:** Node.js 22.x, pnpm 10 (`corepack enable`), a PostgreSQL database
**of your own**, and the [`golang-migrate`](https://github.com/golang-migrate/migrate)
CLI (`brew install golang-migrate`). The review workflow also uses the GitHub
CLI (`gh`).

```bash
pnpm install
cp .env.example .env     # then set DATABASE_URL at minimum
pnpm migrate:up l        # apply migrations to YOUR database (see the warning below)
pnpm dev                 # http://localhost:9002
```

> **Never run a `pnpm migrate:*` command against a shared database.**
> The `l` argument does not mean "a local database". It means "whatever
> `DATABASE_URL` in `.env` points at". `pnpm migrate:up l` applies everything,
> then rolls the newest migration back and re-applies it as a rollback test.
> On a shared database that drops the newest migration's columns, and their
> data, for everyone. Point `.env` at a database only you use.

The argument is `l` (local) or `p` (prod). There is no `dev` argument.

**Getting bill data.** A fresh database has no bills, because the scraper is a
separate service. Ask a maintainer for a database dump and restore it into
your own Postgres.

**Your first account.** New accounts need an invite, so set
`OPEN_SIGN_UP=true` in your own `.env`, then register at `/register`. New accounts are active
immediately, and entering an organization name there makes you that
organization's admin. Without `RESEND_API_KEY`, emails are not sent; in
development the links they would contain are printed in the `pnpm dev`
terminal. Nothing in the app grants the platform `sysadmin` role (needed for
`/analytics`), so set it in SQL:
`UPDATE "user" SET system_role = 'sysadmin' WHERE email = '<you>';`

## Environment variables

[`.env.example`](.env.example) lists every variable the app reads. Only
`DATABASE_URL` is needed to boot; the rest turn on individual features.

| Variable | Needed for |
|---|---|
| `DATABASE_URL` | Everything (app, migrations, codegen) |
| `NEXT_PUBLIC_APP_URL` | Links in emails, OAuth redirects, share and embed links. Defaults to `http://localhost:9002` |
| `OPEN_SIGN_UP` | `true` lets anyone register. Off by default: new accounts need an invite during the beta |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL` | AI summaries and status classification (`src/services/llm.ts`) |
| `LLM` or `VLLM` | The model name sent to that endpoint (`VLLM` wins if both are set) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Verification, password-reset and invite emails |
| `SCRAPER_API_URL` | Asking `bill-scraper` to fetch or refresh a bill |
| `SCRAPER_SECRET` | Shared secret sent to `bill-scraper` as `Authorization: Bearer` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in (hidden unless both are set) |
| `NEXT_PUBLIC_DATA_TRANSPORT` | `fetch` (default) or `action`; see the architecture guide |
| `NEXT_PUBLIC_DEMO_DEADLINES` | `1` uses demo session deadlines |

## Commands

```bash
pnpm dev             # dev server on :9002 (Turbopack)
pnpm build           # production build
pnpm start           # serve the production build
pnpm test            # Vitest, pure-logic unit tests
pnpm test:watch
pnpm typecheck       # tsc --noEmit
pnpm lint            # next lint
pnpm codegen         # regenerate src/db/types.ts from the live database
pnpm migrate:up l    # apply migrations locally (see the migration guide)
pnpm migrate:down 1  # roll back N migrations
pnpm migrate:create <name>
```

`pnpm lint` currently reports warnings and no errors. One-off maintenance and
seed scripts in `scripts/` run with `npx tsx scripts/<name>.ts`; they write to
the database in `.env`, so read one before running it.

`pnpm build` does **not** fail on type or lint errors (`next.config.ts` sets
`ignoreBuildErrors` and `ignoreDuringBuilds`). Run `pnpm typecheck` and
`pnpm lint` yourself. The build is still worth running because it catches
`'use server'` export mistakes and client imports of server-only code.

## How the code is laid out

```
src/
├── app/          Pages, plus the two server transports: actions/ and api/
├── components/   React components grouped by area (kanban, search, testimony, …)
├── hooks/        Custom hooks and React contexts
├── lib/          Pure logic grouped by domain. No database access.
├── db/           queries/ (every Kysely query), migrations/, generated types.ts
├── services/     Third-party integrations only: OpenAI, Resend, scraper, Google
├── types/        Shared TypeScript types
└── data/         Static JSON (session deadlines, Capitol API spec)
scripts/          Migration shell scripts and one-off maintenance scripts
docs/             Architecture, database, role and process docs
```

The three rules that explain most of the structure:

1. **Every database query lives in `src/db/queries/`.** Routes and server
   actions are thin wrappers that authorize and then call a query function.
2. **Client code calls `data.*` from `@/lib/data-client`,** never raw `fetch`.
   Each operation has a server-action version and an API-route version, and a
   flag picks between them.
3. **Authorization goes through the guards in `@/lib/auth/auth-guards`.**

The architecture guide explains each of these.

## Deployment

Deploys are pushes to Dokku from GitHub Actions:

| Branch | Workflow | Dokku app |
|---|---|---|
| `dev` | `.github/workflows/deploy-dev.yml` | `bill-tracker-dev` |
| `main` | `.github/workflows/deploy.yml` | `bill-tracker-next` (production) |

`app.json` runs `pnpm migrate:up p` before each deploy, which applies pending
migrations with the server's `DATABASE_URL` and skips the rollback test. A
Linux `migrate` binary is committed at `bin/migrate`. Feature work merges into `dev`; production is a `dev` → `main`
pull request.

## License

No license file has been added to this repository yet.
