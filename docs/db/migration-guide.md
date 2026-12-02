# Database Migration Guide

Migrations are sequential SQL files in `src/db/migrations/`, applied with the
[`golang-migrate`](https://github.com/golang-migrate/migrate) CLI. Each change
is a pair of files:

```
src/db/migrations/000040_add_something.up.sql     # apply
src/db/migrations/000040_add_something.down.sql   # undo
```

The `pnpm migrate:*` scripts wrap shell scripts in `scripts/migrations/`. They
read `DATABASE_URL` from `.env` in the repository root.

## Setup

Install the CLI once:

```bash
brew install golang-migrate     # macOS
scoop install migrate           # Windows
```

> **Use a database only you use.** `l` means "the database in `.env`", not "a
> local database". Never run `migrate:up l`, `migrate:down` or
> `migrate:down-all` with `DATABASE_URL` pointing at a shared dev database:
> the rollback test and the down commands drop the newest migration's columns
> and their data for everyone.

Set `DATABASE_URL` in `.env`. For a local database without TLS, end it with
`?sslmode=disable`. Keep the values in `.env` free of spaces and quotes, because
the scripts load the file with `export $(cat .env | xargs)`.

## Commands

| Command | What it does |
|---|---|
| `pnpm migrate:version` | Print the current migration version |
| `pnpm migrate:create <name>` | Create the next numbered `.up.sql` / `.down.sql` pair |
| `pnpm migrate:up l` | Apply all pending migrations locally, then test the rollback (see below) |
| `pnpm migrate:up l 1` | Apply only the next 1 migration (any number works), then test the rollback |
| `pnpm migrate:down <n>` | Roll back `n` migrations |
| `pnpm migrate:down-all` | Roll back everything. **Drops all tables** |
| `pnpm migrate:force <version>` | Set the recorded version without running SQL (for a dirty database) |

`migrate:up` requires an environment argument: `l` or `local`, `p` or `prod`.
Anything else, including `dev`, prints a usage error.

### What `pnpm migrate:up l` really does

It runs three steps:

1. `up`: apply all pending migrations.
2. `down 1`: roll back the newest migration.
3. `up`: apply it again.

Steps 2 and 3 prove that your `.down.sql` works. They run every time, even when
nothing was pending, so the newest migration's `down` executes against your
local database on each call. Most downs only drop a column or table that is
re-created a moment later, but a down that deletes rows deletes them for real.
(`000036_testimony_rounds.down.sql` is one: it collapses per-round testimonies.)
Read the newest `.down.sql` before running this against data you want to keep.

### Production

`pnpm migrate:up p` runs on every Dokku deploy, from the `predeploy` hook in
`app.json`. It differs from local in three ways:

- It prepends `../bin/` to `PATH` to find a Linux `migrate` binary. A copy is
  committed at `bin/migrate`; where `../bin/` resolves on the server depends on
  the deploy's working directory.
- It reads `DATABASE_URL` from the server's environment, not from `.env`.
- It stops after `up`. The rollback test is skipped, and a failed migration
  fails the deploy.

You should not need to run the prod form by hand.

## Writing a migration

```bash
pnpm migrate:create add_user_timezone
```

Then fill in both files. Conventions used throughout this repository:

- Make statements safe to re-run: `CREATE TABLE IF NOT EXISTS`,
  `ADD COLUMN IF NOT EXISTS`, `DROP ... IF EXISTS`.
- Start the file with a comment that says why the change exists.
- The `user` table must be quoted: `"user"`.
- Decide the `ON DELETE` behavior of every foreign key on purpose and say why
  when it is not `CASCADE`.
- The `.down.sql` must return the schema to exactly the previous state.
- Never edit a migration that has been merged. Other databases have already
  run it. Write a new one.

After it applies cleanly:

```bash
pnpm migrate:up l
pnpm codegen        # regenerates src/db/types.ts from the live database
```

Commit the two SQL files and the regenerated `src/db/types.ts` together, and
add the new table or columns to [`schema.md`](schema.md).

### Changing an enum

`bill_status` is a Postgres enum, created in migration 000013 and not altered
since, so there is no earlier example to copy. Enums break two of the rules
above: Postgres cannot drop an enum value, so the down cannot restore the
previous state, and `migrate:up l` re-runs down then up.

- Up: `ALTER TYPE bill_status ADD VALUE IF NOT EXISTS 'newValue' BEFORE 'existingValue';`
- Down: a no-op with a comment saying why.
- `ADD VALUE` cannot be used in the same transaction as a statement that uses
  the new value, so put any data update in a later migration.
- The enum is shared with `bill-scraper`. Coordinate the change with that
  repository.

The code changes that go with a new status are listed under "Add a bill
status" in the [architecture guide](../architecture/ARCHITECTURE.md#add-a-bill-status).

## Troubleshooting

**"Dirty database version N."** A migration failed partway. Fix the SQL, then
tell golang-migrate which version the database is really at and try again:

```bash
pnpm migrate:force <last_good_version>   # usually N - 1
pnpm migrate:up l
```

If the failed migration applied some statements before failing, undo those by
hand first, or make the migration idempotent so it can run over them.

**"no change."** Nothing was pending. The rollback test still ran.

**`migrate: command not found`.** The golang-migrate CLI is not installed or
not on your `PATH`.

**Two branches added the same migration number.** Whoever merges second
renumbers their files to the next free number. Make the renumbered migration
idempotent so databases that already ran it under the old number are unharmed
(`000039_user_preferences_interests.up.sql` is an example).

**`types.ts` did not change after `pnpm codegen`.** Codegen reads the live
database at `DATABASE_URL`, so the migration has to be applied there first.

## Running the CLI directly

The scripts are thin. The equivalent raw commands:

```bash
migrate create -ext sql -dir src/db/migrations -seq <name>
migrate -database "$DATABASE_URL" -path src/db/migrations up
migrate -database "$DATABASE_URL" -path src/db/migrations down 1
migrate -database "$DATABASE_URL" -path src/db/migrations force <version>
migrate -database "$DATABASE_URL" -path src/db/migrations version
```
