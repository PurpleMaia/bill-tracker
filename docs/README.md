# Documentation map

What each document is for, and whether it describes the code as it is now or a
decision made in the past.

## Start here

New to the project? Read these in order.

1. [`../README.md`](../README.md): what the app is and how to run it.
2. [`architecture/ARCHITECTURE.md`](architecture/ARCHITECTURE.md): how the
   code is organized and how a request travels through it.
3. [`../CONTRIBUTING.md`](../CONTRIBUTING.md): branches, checks, and pull
   requests.

Coding agents: [`../CLAUDE.md`](../CLAUDE.md) is the rule file.
[`../AGENTS.md`](../AGENTS.md) points to it.

## Living documents

These describe the current code. If you change what they describe, update them
in the same pull request.

| Document | Covers |
|---|---|
| [`architecture/ARCHITECTURE.md`](architecture/ARCHITECTURE.md) | Structure, the data-client, auth guards, multi-tenancy, bill status, feature map, common tasks |
| [`design/design-system.md`](design/design-system.md) | Colours, type, shape and component rules for the UI, and where each lives in code |
| [`db/schema.md`](db/schema.md) | Every table and column. `src/db/types.ts` is the generated source of truth |
| [`db/migration-guide.md`](db/migration-guide.md) | Writing, running, and recovering migrations |
| [`logic/board-population/role-views.md`](logic/board-population/role-views.md) | What each kind of user can see and do |
| [`capitol-api-reference.md`](capitol-api-reference.md) | The Hawaiʻi Capitol website API (spec in `src/data/v1.json`). Reference only: the app does not call this API |
| [`playbooks/dependabot-automerge-playbook.md`](playbooks/dependabot-automerge-playbook.md) | How Dependabot security PRs are tested, reviewed, and auto-merged (`.docx` is an export of the same text) |
| [`playbooks/uptime-monitoring.md`](playbooks/uptime-monitoring.md) | The `/api/health` endpoint, the Better Stack monitors that call it, and what to do when an alert fires |

## Diagrams

draw.io sources with SVG exports. They are older than the text documents, so
treat them as orientation and confirm details against the code.

| Diagram | Shows |
|---|---|
| `architecture/high-level/` | The system at a glance |
| `logic/board-population/Tracker Board Population.*` | How the board's bill list is assembled |
| `logic/scraper/Scraper.drawio` | The scraper flow (the scraper itself is a separate repository) |
| `db/uml-diagram.png` | An entity diagram. It predates recent tables; use `db/schema.md` |
| `logic/deprecated/` | Flows that no longer exist, kept for history |

## Historical records

`superpowers/specs/` and `superpowers/plans/` hold one dated design document
and one implementation plan per feature, named `YYYY-MM-DD-<feature>`.

They are **snapshots of intent at the time they were written**. File paths,
route names, and function names in them are often out of date. For example the
routes `/discover`, `/your-bills` and `/boards` in older specs are now
`/find-bills`, `/tracker` and `/community`. Read a spec to learn why a feature
works the way it does. Read the code to learn how it works today.

Do not edit old specs to match the code. Add a new dated document for a new
change.

## Generated, not hand-written

| Path | What it is |
|---|---|
| `src/db/types.ts` | Database types from `pnpm codegen` |
| `graphify-out/GRAPH_REPORT.md`, `graph.json` | A generated knowledge graph of the code, used by coding agents for navigation. A snapshot: check its date |
