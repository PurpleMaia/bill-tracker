# Database Schema

> **Source of truth:** this document is written by hand, but the authoritative
> schema is the generated file [`src/db/types.ts`](../../src/db/types.ts)
> (produced by `kysely-codegen` — run `pnpm codegen`) plus the SQL migrations in
> [`src/db/migrations/`](../../src/db/migrations). If this doc and `types.ts`
> ever disagree, `types.ts` wins. After changing the schema (a new migration),
> run `pnpm codegen` and update this file.

This database is shared with the companion `bill-scraper` codebase, which
populates the legislative tables (`bills`, `status_updates`, `bill_versions`,
`committee_reports`, `legislators`, `committees`, `scraping_stats`). This app
reads those and writes the user-owned tables, plus a few columns on the
legislative ones: `bills.bill_status`, `dead`, `current_committee`,
`food_related` and `ai_misclassification_type`, the `ai_summary` columns, and
all of `bill_introducers`. Changing a scraper-populated table affects both
codebases. Who writes each status field, and when, is in the "Bill status"
section of the architecture guide.

PostgreSQL, 29 tables, migrations `000001`–`000039`. All IDs are `uuid` unless
noted.
`Generated<>` marks columns the database fills in (defaults, `DEFAULT
gen_random_uuid()`, `DEFAULT now()`), so inserts may omit them.

## Table of contents

- [Auth & identity](#auth--identity): `user`, `auth_key`, `sessions`, `password_reset_tokens`
- [Multi-tenancy](#multi-tenancy): `tenants`, `members`, `invite_tokens`, `org_follows`
- [Bills & tracking](#bills--tracking): `bills`, `user_bills`, `org_bills`, `status_updates`, `user_bill_preferences`, `user_preferences`
- [Tags](#tags): `tags`, `bill_tags`
- [Proposals & supervision](#proposals--supervision): `pending_proposals`, `supervisor_users`
- [Bill versions & reports](#bill-versions--reports): `bill_versions`, `committee_reports`
- [Legislators & committees](#legislators--committees): `legislators`, `committees`, `committee_chairs`, `bill_introducers`, `legislator_contacts`
- [Testimony](#testimony): `testimonies`
- [Comments & notifications](#comments--notifications): `bill_comments`, `bill_views`, `bill_positions`, `notifications`
- [Operational](#operational): `usage_events`, `scraping_stats`, `archived_current_committee_backup`, `schema_migrations`
- [Foreign keys summary](#foreign-keys-summary)
- [Enumerated types](#enumerated-types)

---

## Auth & identity

### user
The `user` table is quoted (`"user"`) in SQL because `user` is a reserved word.

| Column                | Type                    | Notes                                              |
| --------------------- | ----------------------- | -------------------------------------------------- |
| id                    | uuid PK (Generated)     |                                                    |
| username              | text                    |                                                    |
| email                 | text                    |                                                    |
| first_name            | text \| null            | nullable: older and some Google accounts have none; the UI prompts to complete the profile |
| last_name             | text \| null            |                                                    |
| account_status        | text                    | must be `active` to log in (others include `unverified`, `pending`) |
| system_role           | enum `Sysrole`          | `sysadmin` \| `user` — global role                 |
| role                  | text (Generated)        | **Legacy** role (`admin`/`supervisor`/`intern`/`user`); being phased out in favor of `system_role` + per-org `members.org_role` |
| requested_admin       | boolean (Generated)     | user asked to be an org admin                      |
| requested_supervisor  | boolean \| null (Gen.)  |                                                    |
| email_verified        | boolean \| null (Gen.)  |                                                    |
| verification_token    | text \| null            | email-verification token                           |
| auth_provider         | text \| null (Gen.)     | e.g. `password` / `google`                         |
| google_id             | text \| null            | set for Google-OAuth accounts                      |
| profile_picture_url   | text \| null            |                                                    |
| created_at            | timestamp \| null (Gen.)|                                                    |

### auth_key
Password (and Google refresh token) storage, one row per user.

| Column                | Type                    | Notes                        |
| --------------------- | ----------------------- | ---------------------------- |
| id                    | uuid PK (Generated)     |                              |
| user_id               | uuid \| null FK         | → `user.id`                  |
| hashed_password       | text \| null            | bcrypt hash                  |
| google_refresh_token  | text \| null            |                              |
| created_at            | timestamp \| null (Gen.)|                              |

### sessions
Custom session store (see `src/lib/auth/session.ts`). The cookie holds a raw
token; this table stores the value it is matched against.

| Column         | Type                     | Notes         |
| -------------- | ------------------------ | ------------- |
| id             | uuid PK (Generated)      |               |
| user_id        | uuid \| null FK          | → `user.id`   |
| session_token  | text                     |               |
| expires_at     | timestamp                |               |
| created_at     | timestamp \| null (Gen.) |               |

### password_reset_tokens
Backs the forgot-password flow. Only a hash of the token is stored.

| Column      | Type                 | Notes                    |
| ----------- | -------------------- | ------------------------ |
| id          | uuid PK (Generated)  |                          |
| user_id     | uuid FK              | → `user.id` (CASCADE)    |
| token_hash  | text                 |                          |
| expires_at  | timestamp            |                          |
| used_at     | timestamp \| null    | set once redeemed        |
| created_at  | timestamp (Generated)|                          |

---

## Multi-tenancy

### tenants
An organization. Each has its own members, tracked bills, tags, and statuses.

| Column           | Type                     | Notes                                          |
| ---------------- | ------------------------ | ---------------------------------------------- |
| id               | uuid PK (Generated)      |                                                |
| name             | text                     |                                                |
| slug             | text                     | URL-friendly identifier                        |
| description      | text (Generated)         | shown on the org's public board                |
| public_board     | boolean (Generated)      | if true, the org's board is viewable publicly  |
| branding_config  | jsonb \| null            | per-org branding (colors, logo, …)             |
| created_at       | timestamp \| null (Gen.) |                                                |

### members
Join table linking users to tenants, with a per-org role.

| Column      | Type                     | Notes                          |
| ----------- | ------------------------ | ------------------------------ |
| id          | uuid PK (Generated)      |                                |
| tenant_id   | uuid FK                  | → `tenants.id`                 |
| user_id     | uuid FK                  | → `user.id`                    |
| org_role    | enum `OrgRole` (Gen.)    | `admin` \| `worker`            |
| created_at  | timestamp \| null (Gen.) |                                |

### invite_tokens
Email invitations to join a tenant. Claimed atomically at registration.

| Column      | Type                     | Notes                                     |
| ----------- | ------------------------ | ----------------------------------------- |
| id          | uuid PK (Generated)      |                                           |
| tenant_id   | uuid FK                  | → `tenants.id`                            |
| email       | text                     | invitee's email (must match at register)  |
| token       | text                     |                                           |
| status      | text (Generated)         | `pending` → `accepted` / expired          |
| invited_by  | uuid FK                  | → `user.id` (CASCADE)                     |
| expires_at  | timestamp                |                                           |
| accepted_at | timestamp \| null        |                                           |
| created_at  | timestamp \| null (Gen.) |                                           |

### org_follows
A user "following" a public org board (without being a member).

| Column      | Type                | Notes           |
| ----------- | ------------------- | --------------- |
| id          | uuid PK (Generated) |                 |
| tenant_id   | uuid FK             | → `tenants.id`  |
| user_id     | uuid FK             | → `user.id`     |
| created_at  | timestamp (Generated)|                |

---

## Bills & tracking

### bills
Global bill records scraped from the Hawaii Legislature. Not tenant-scoped —
organizations relate to bills through `user_bills` / `org_bills`.

| Column                   | Type                      | Notes                                                    |
| ------------------------ | ------------------------- | -------------------------------------------------------- |
| id                       | uuid PK (Generated)       |                                                          |
| bill_number              | text \| null              | e.g. `HB1494`                                            |
| bill_title               | text \| null              |                                                          |
| bill_url                 | text                      | canonical capitol.hawaii.gov URL                         |
| description              | text                      |                                                          |
| introducer               | text \| null              |                                                          |
| committee_assignment     | text \| null              | ordered committee list; **first = met first** (referral order) |
| current_committee        | text[] \| null            | acronyms of the committee(s) the bill is waiting in now. NULL outside live session years or when unresolved. GIN-indexed |
| companions               | jsonb \| null             | companion measures from the Capitol, written by bill-scraper: `[{"bill_number":"SB456","year":2025}]` (year from the companion's own link). NULL = not scraped, `[]` = none. Read by `db/queries/companions.ts` (`000043`) |
| current_status_string    | text                      | raw status text from the scraper                         |
| bill_status              | enum `BillStatus` \| null (Gen.) | **derived public status** (see `deriveBillStatus`) |
| ai_status                | enum `BillStatus` \| null | status classified from official records (the floor for derivation). **NULL for most rows**, so seed org statuses from `bill_status` |
| ai_misclassification_type| enum `AiMisclassification` \| null | `false_negative` \| `false_positive` (feedback)  |
| food_related             | boolean \| null (Gen.)    | AI-flagged; public users see only food-related bills     |
| dead                     | boolean (Generated)       | failed (see `dead-bill.ts`). Written by `scripts/update-dead-flags.ts --year <year>` (and the session cleanup scripts), run by hand |
| archived                 | boolean (Generated)       | hidden from default views; whole past sessions, set by data migration (2026: `000040`; 2025 was set by hand). The Legislature stops serving archived sessions, so they can't be scraped: Refresh is disabled and bill-scraper refuses them (409). `000041` clears `current_committee` on archived bills (kept in `archived_current_committee_backup` for rollback) |
| nickname                 | text \| null              | the nickname the app displays                            |
| year                     | integer \| null           | session year                                             |
| created_at               | timestamp \| null (Gen.)  |                                                          |
| updated_at               | timestamp \| null (Gen.)  |                                                          |

Search on `bills`: a generated `search_vector` tsvector column with a GIN index
(migration 000031; the column is absent from `src/db/types.ts` and is only
referenced through raw `sql` fragments in `searchBills`), plus trigram GIN
indexes on `bill_number`, `bill_title` and `description` (000031, 000033) for
substring matches.

### user_bills
Which user tracks which bill, scoped to a tenant. **Note:** `tenant_id` is
nullable and roughly two thirds of rows have `tenant_id = NULL` — strict
tenant-scoped queries can miss them (see `docs/architecture/ARCHITECTURE.md`).
Two partial unique indexes (migration 000032) prevent duplicates: one row per
`(user_id, bill_id, tenant_id)` where the tenant is set, and one per
`(user_id, bill_id)` where it is NULL. A user can therefore hold both a
personal row and a tenant row for the same bill.

| Column      | Type                     | Notes                              |
| ----------- | ------------------------ | ---------------------------------- |
| id          | uuid PK (Generated)      |                                    |
| user_id     | uuid \| null FK          | → `user.id`                        |
| bill_id     | uuid \| null FK          | → `bills.id`                       |
| tenant_id   | uuid \| null FK          | → `tenants.id` (org scope)         |
| adopted_at  | timestamp \| null (Gen.) | when the bill was tracked          |

### org_bills
Each organization's own status for a bill. The set of org statuses for a bill
feeds the derived public `bills.bill_status`.

| Column      | Type                        | Notes                     |
| ----------- | --------------------------- | ------------------------- |
| bill_id     | uuid FK                     | → `bills.id`              |
| tenant_id   | uuid FK                     | → `tenants.id`            |
| bill_status | enum `BillStatus` (Gen.)    | this org's status         |
| updated_at  | timestamp \| null (Gen.)    |                           |

### status_updates
Individual status lines scraped for a bill (the newest ~10 feed the LLM).

| Column      | Type                | Notes         |
| ----------- | ------------------- | ------------- |
| id          | uuid PK (Generated) |               |
| bill_id     | uuid FK             | → `bills.id`  |
| chamber     | text                | `H` / `S`     |
| date        | text                |               |
| statustext  | text                |               |

### user_bill_preferences
**Unused.** Meant for per-user bill nicknames. It is written only by
`api/bills/nickname/route.ts`, which nothing calls, and it is never read (the
app shows `bills.nickname`). It has no tenant column. Do not use it as a
pattern for per-user bill data; model that on `user_bills`. Unique on
`(user_id, bill_id)`.

| Column      | Type                | Notes        |
| ----------- | ------------------- | ------------ |
| id          | uuid PK (Generated) |              |
| user_id     | uuid FK             | → `user.id`  |
| bill_id     | uuid FK             | → `bills.id` |
| nickname    | text                |              |
| created_at  | timestamp (Generated)|             |
| updated_at  | timestamp (Generated)|             |

### user_preferences
Per-user app settings (one row per user; `user_id` is the PK).

| Column               | Type                 | Notes                                  |
| -------------------- | -------------------- | -------------------------------------- |
| user_id              | uuid PK FK           | → `user.id` (CASCADE)                  |
| ai_opt_in            | boolean (Generated)  | opt in to AI features                  |
| kanban_detailed_view | boolean (Generated)  | detailed vs. simplified board columns  |
| email_comment_notifications | boolean (Generated) | default true; email copies of comment notifications (000046) |
| interest_topics      | text[] (Generated)   | topics picked for recommended bills    |
| interest_keywords    | text[] (Generated)   | free-text interests for recommendations |
| onboarded_at         | timestamptz \| null   | NULL means "show the interest picker"  |
| created_at           | timestamp (Generated)|                                        |
| updated_at           | timestamp (Generated)|                                        |

---

## Tags
Tags are **tenant-scoped**: a bill can carry different tags per organization.

### tags

| Column      | Type                 | Notes            |
| ----------- | -------------------- | ---------------- |
| id          | uuid PK (Generated)  |                  |
| name        | text                 |                  |
| color       | text \| null         |                  |
| tenant_id   | uuid FK              | → `tenants.id`   |
| created_at  | timestamp (Generated)|                  |
| updated_at  | timestamp (Generated)|                  |

### bill_tags
Join table between bills and tags.

| Column      | Type                 | Notes         |
| ----------- | -------------------- | ------------- |
| id          | uuid PK (Generated)  |               |
| bill_id     | uuid FK              | → `bills.id` (CASCADE) |
| tag_id      | uuid FK              | → `tags.id` (CASCADE). Unique on `(bill_id, tag_id)` |
| created_at  | timestamp (Generated)|               |

---

## Proposals & supervision

### pending_proposals
**Retired:** the app no longer writes new rows. A worker's request to change a
bill's status, which an admin approved. Only org admins change a status now.

| Column                | Type                     | Notes                                    |
| --------------------- | ------------------------ | ---------------------------------------- |
| id                    | uuid PK (Generated)      |                                          |
| bill_id               | uuid FK                  | → `bills.id`                             |
| tenant_id             | uuid \| null FK          | → `tenants.id`                           |
| current_status        | text                     | status when proposed                     |
| proposed_status       | text                     | requested status                         |
| note                  | text \| null             |                                          |
| approval_status       | text \| null (Generated) | `pending` / `approved` / `rejected`      |
| proposed_by_user_id   | uuid FK                  | → `user.id`                              |
| approved_by_user_id   | uuid \| null FK          | → `user.id`                              |
| proposed_at           | timestamp (Generated)    |                                          |
| approved_at           | timestamp \| null        |                                          |

### supervisor_users
Supervisor → worker relationships (legacy supervision model).

| Column         | Type                 | Notes                        |
| -------------- | -------------------- | ---------------------------- |
| id             | uuid PK (Generated)  |                              |
| supervisor_id  | uuid FK              | → `user.id` (CASCADE)        |
| user_id        | uuid FK              | → `user.id` (the worker)     |
| created_at     | timestamp (Generated)|                              |

---

## Bill versions & reports
Both back the "Versions & Reports" tab. Each stores a document link plus an
optional AI summary with provenance (`summary_prompt_version`,
`summary_generated_at`).

### bill_versions

| Column                  | Type                     | Notes                                   |
| ----------------------- | ------------------------ | --------------------------------------- |
| id                      | uuid PK (Generated)      |                                         |
| bill_id                 | uuid FK                  | → `bills.id`                            |
| label                   | text                     | e.g. `HD1`, `SD2`, `CD1`                |
| html_link               | text \| null             |                                         |
| pdf_link                | text \| null             |                                         |
| original_text           | text \| null             | extracted plain text                    |
| ai_summary              | text \| null             |                                         |
| summary_prompt_version  | text \| null             | which prompt produced the summary       |
| summary_generated_at    | timestamp \| null        |                                         |
| created_at              | timestamp \| null (Gen.) |                                         |
| updated_at              | timestamp \| null (Gen.) |                                         |

### committee_reports

| Column                  | Type                     | Notes                          |
| ----------------------- | ------------------------ | ------------------------------ |
| id                      | uuid PK (Generated)      |                                |
| bill_id                 | uuid FK                  | → `bills.id`                   |
| label                   | text                     |                                |
| report_code             | text \| null             | e.g. `HSCR123`                 |
| html_link               | text \| null             |                                |
| pdf_link                | text \| null             |                                |
| original_text           | text \| null             |                                |
| ai_summary              | text \| null             |                                |
| summary_prompt_version  | text \| null             |                                |
| summary_generated_at    | timestamp \| null        |                                |
| created_at              | timestamp \| null (Gen.) |                                |
| updated_at              | timestamp \| null (Gen.) |                                |

---

## Legislators & committees

### legislators

| Column      | Type                     | Notes                          |
| ----------- | ------------------------ | ------------------------------ |
| id          | uuid PK (Generated)      |                                |
| member_id   | text                     | capitol member identifier      |
| first_name  | text \| null             |                                |
| last_name   | text \| null             |                                |
| chamber     | text \| null             | `House` / `Senate`             |
| district    | integer \| null          |                                |
| area        | text \| null             |                                |
| party       | text \| null             |                                |
| email       | text \| null             |                                |
| phone       | text \| null             |                                |
| room        | text \| null             |                                |
| in_office   | boolean (Generated)      |                                |
| term_ended  | timestamp \| null        |                                |
| created_at  | timestamp (Generated)    |                                |
| updated_at  | timestamp (Generated)    |                                |

### committees

| Column      | Type                     | Notes                     |
| ----------- | ------------------------ | ------------------------- |
| id          | uuid PK (Generated)      |                           |
| acronym     | text                     | e.g. `FIN`, `WAM`         |
| name        | text                     |                           |
| chamber     | text \| null             |                           |
| is_active   | boolean (Generated)      |                           |
| created_at  | timestamp \| null (Gen.) |                           |
| updated_at  | timestamp \| null (Gen.) |                           |

### committee_chairs
Which legislator chairs which committee (used to route legislator-contact
outreach when a bill is awaiting a hearing).

| Column         | Type                     | Notes                        |
| -------------- | ------------------------ | ---------------------------- |
| id             | uuid PK (Generated)      |                              |
| committee_id   | uuid FK                  | → `committees.id` (CASCADE)  |
| legislator_id  | uuid FK                  | → `legislators.id`           |
| role           | text                     | e.g. `chair` / `vice`        |
| is_active      | boolean (Generated)      |                              |
| started_at     | timestamp (Generated)    |                              |
| ended_at       | timestamp \| null        |                              |
| created_at     | timestamp \| null (Gen.) |                              |
| updated_at     | timestamp \| null (Gen.) |                              |

### bill_introducers
The legislators who introduced a bill, in the order the bill lists them.
Primary key `(bill_id, legislator_id)`. Backfilled by
`scripts/backfill-legislator-links.ts`.

| Column         | Type     | Notes                                               |
| -------------- | -------- | --------------------------------------------------- |
| bill_id        | uuid FK  | → `bills.id` (CASCADE)                              |
| legislator_id  | uuid FK  | → `legislators.id` (no cascade)                     |
| position       | integer  | 0-based; 0 is the primary introducer                |

### legislator_contacts
The outreach log behind the Contact Legislators tab: one row per legislator (or
the Governor's office) a user reached out to about a bill. `tenant_id` records
the org the user acted for, so teammates see each other's outreach.
A `hearing` contact records the committee it asked (`chamber` + `committee`,
like a testimony round), so a bill that moves to its next committee asks again;
older rows and other stages leave both NULL and fall back to "contacted on or
after the bill's latest status date".

| Column        | Type                     | Notes                                                          |
| ------------- | ------------------------ | -------------------------------------------------------------- |
| id            | uuid PK (Generated)      |                                                                |
| bill_id       | uuid FK                  | → `bills.id` (CASCADE)                                         |
| user_id       | uuid FK                  | → `user.id` (CASCADE)                                          |
| tenant_id     | uuid \| null FK          | → `tenants.id` (SET NULL)                                      |
| stage         | text                     | `hearing` / `conference` / `governor` / `intentToVeto` / `override` |
| recipient     | text                     | who was contacted                                              |
| method        | text (Generated)         | `email` (default) / `call` / `form` / `meeting` / `other`      |
| note          | text \| null             |                                                                |
| chamber       | text \| null             | `hearing` contacts only: `house` / `senate` hearing the bill (000042) |
| committee     | text \| null             | `hearing` contacts only: the committee step asked about, joint referrals joined with `/` (`AGR/WAL`) |
| contacted_at  | timestamptz (Generated)  |                                                                |

---

## Testimony
Rich-text testimony drafted in the app (Tiptap JSON), optionally submitted.
A user may write **one testimony per hearing round** of a bill (each committee
in each chamber, and conference), so the table is unique on
`(user_id, bill_id, coalesce(chamber,''), coalesce(committee,''))`
(migration 000036). Rows from before that migration have both round columns
NULL.

**Testimony is encrypted at rest**, drafts and submitted alike. `content_json`
holds an AES-256-GCM envelope `{"__enc":"aes-256-gcm:v1","iv","tag","ct"}`
(bound to the row's `id`) instead of the Tiptap document; rows written before
encryption (or with no key configured locally) are plaintext and read as-is. Key: `TESTIMONY_ENCRYPTION_KEY`. Code:
`src/lib/testimony/testimony-crypto.ts`, applied in `src/db/queries/testimony.ts`
— always read the body through those queries, never `content_json` directly.
Rows from before encryption are converted by `scripts/encrypt-testimony.ts`.

### testimonies

| Column        | Type                     | Notes                                     |
| ------------- | ------------------------ | ----------------------------------------- |
| id            | uuid PK (Generated)      |                                           |
| bill_id       | uuid FK                  | → `bills.id`                              |
| user_id       | uuid FK                  | → `user.id`                               |
| tenant_id     | uuid \| null FK          | → `tenants.id`                            |
| chamber       | text \| null             | `house` / `senate` / `conference` (the hearing round) |
| committee     | text \| null             | committee acronym for the round           |
| author_name   | text (Generated)         |                                           |
| organization  | text (Generated)         |                                           |
| position      | text, nullable           | `support` / `oppose` / `support_with_amendments` / `comments`; NULL until the writer chooses, and required before it is marked submitted (000044 retired `comments`, 000048 brought it back, 000049 dropped the `support` default) |
| content_json  | jsonb (Generated)        | Tiptap document; **encrypted** (see below) |
| submitted_at  | timestamp \| null (Gen.) | null while a draft                        |
| created_at    | timestamp (Generated)    |                                           |
| updated_at    | timestamp (Generated)    |                                           |

---


## Comments & notifications

### bill_comments
The bill dialog's Comments tab (000045). With `tenant_id` set it is an org
comment, visible to every member of that org and shown with the author's name,
current org role (Admin / Worker, or "Former member") and timestamp. With
`tenant_id` NULL it is a personal note, visible only to its author. Authors may
delete their own; an org admin may delete any comment in their org.

| Column     | Type                  | Notes                                                    |
| ---------- | --------------------- | -------------------------------------------------------- |
| id         | uuid PK (Generated)   |                                                          |
| bill_id    | uuid FK               | → `bills.id` (CASCADE)                                   |
| user_id    | uuid FK               | → `user.id` (CASCADE)                                    |
| tenant_id  | uuid \| null FK       | → `tenants.id` (CASCADE); NULL = personal note           |
| body       | text                  | 1–4000 chars (CHECK)                                     |
| created_at | timestamptz (Generated) | default `now()`                                        |

---

### bill_views
What each person has seen of a bill (000047), for the "New" mark on their board's
cards. `seen_updates` is how many `status_updates` rows the bill had when they
last opened it, or when it first showed on their board; more than that now means
something new. Personal, not per org. Until the migration is run the app simply
shows no marks.

| Column       | Type                    | Notes                              |
| ------------ | ----------------------- | ---------------------------------- |
| user_id      | uuid PK, FK             | → `user.id` (CASCADE)              |
| bill_id      | uuid PK, FK             | → `bills.id` (CASCADE)             |
| seen_updates | integer                 | CHECK ≥ 0                          |
| seen_at      | timestamptz (Generated) |                                    |

### bill_positions
Where each person stands on a bill (000050): one private answer per person per
bill, set in the bill details, on the contact page or in the testimony writer, and
read by all three. No row means they haven't said. Personal, not per org, and never
shown to teammates or admins. The migration starts it from testimony already
submitted. Until it is run the app works but forgets the answer on reload.

| Column     | Type                    | Notes                                                        |
| ---------- | ----------------------- | ------------------------------------------------------------ |
| user_id    | uuid PK, FK             | → `user.id` (CASCADE)                                        |
| bill_id    | uuid PK, FK             | → `bills.id` (CASCADE)                                       |
| position   | text                    | CHECK `support`, `support_with_amendments`, `oppose`, `comments` |
| updated_at | timestamptz (Generated) |                                                              |

### notifications
In-app notifications, listed in the avatar (account) menu; one row per
recipient (000046). The only `type` today is `bill_comment`: when an org
comment is posted, every OTHER member of that org who tracks the bill (a
`user_bills` row scoped to the org, or with NULL `tenant_id`) gets a row, plus
an email unless `user_preferences.email_comment_notifications` is false.
Written after the response by `services/comment-notifications.ts`.

| Column        | Type                    | Notes                                         |
| ------------- | ----------------------- | --------------------------------------------- |
| id            | uuid PK (Generated)     |                                               |
| user_id       | uuid FK                 | recipient → `user.id` (CASCADE)               |
| type          | text                    | `bill_comment` (CHECK)                        |
| tenant_id     | uuid \| null FK         | → `tenants.id` (CASCADE)                      |
| bill_id       | uuid FK                 | → `bills.id` (CASCADE)                        |
| comment_id    | uuid \| null FK         | → `bill_comments.id` (CASCADE)                |
| actor_user_id | uuid \| null FK         | who caused it → `user.id` (SET NULL)          |
| created_at    | timestamptz (Generated) |                                               |
| read_at       | timestamptz \| null     | NULL = unread                                 |

---

## Operational

### usage_events
Product-usage events (logins, signups, status changes, page views, feature
actions) behind the sysadmin `/analytics` dashboard. **Aggregates only:** no IP
addresses or user agents are stored, and the dashboard never shows one person's
activity.

| Column      | Type                    | Notes                                              |
| ----------- | ----------------------- | -------------------------------------------------- |
| id          | uuid PK (Generated)     |                                                    |
| event       | text                    | event name (see `src/lib/analytics/events.ts`)     |
| user_id     | uuid \| null FK         | → `user.id` (SET NULL)                             |
| tenant_id   | uuid \| null FK         | → `tenants.id` (SET NULL)                          |
| anon_id     | text \| null            | identifies a signed-out browser                    |
| path        | text \| null            |                                                    |
| props       | jsonb (Generated)       | event properties, default `{}`                     |
| created_at  | timestamptz (Generated) |                                                    |

### scraping_stats
One row per scrape run (health/telemetry for the ingest job).

| Column           | Type                     | Notes         |
| ---------------- | ------------------------ | ------------- |
| id               | uuid PK (Generated)      |               |
| last_scrape_time | timestamp                |               |
| bills_scraped    | integer \| null (Gen.)   |               |
| success          | boolean \| null (Gen.)   |               |
| error_message    | text \| null             |               |
| created_at       | timestamp \| null (Gen.) |               |

### archived_current_committee_backup
The `bills.current_committee` values migration `000041` cleared from archived bills, kept
only so its down can restore them. Nothing in the app reads it.

| Column            | Type                           | Notes |
| ----------------- | ------------------------------ | ----- |
| bill_id           | uuid PK → `bills.id` (cascade) |       |
| current_committee | text[]                         |       |

### schema_migrations
Managed by the `golang-migrate` CLI — **do not edit by hand.**

| Column  | Type    | Notes                                   |
| ------- | ------- | --------------------------------------- |
| version | int8    | current migration version               |
| dirty   | boolean | true if a migration failed partway (see `pnpm migrate:force`) |

---

## Foreign keys summary

Grouped by referenced table (all `ON DELETE CASCADE` unless noted):

**→ `user.id`**
- `auth_key.user_id`, `sessions.user_id`, `password_reset_tokens.user_id`
- `members.user_id`, `org_follows.user_id`, `invite_tokens.invited_by`
- `user_bills.user_id`, `user_bill_preferences.user_id`, `user_preferences.user_id`
- `pending_proposals.proposed_by_user_id`, `pending_proposals.approved_by_user_id` (no cascade)
- `supervisor_users.supervisor_id`, `supervisor_users.user_id`
- `testimonies.user_id`, `legislator_contacts.user_id`, `bill_comments.user_id`
- `usage_events.user_id` (`ON DELETE SET NULL`)

**→ `tenants.id`**
- `members.tenant_id`, `invite_tokens.tenant_id`, `org_follows.tenant_id`
- `tags.tenant_id`, `org_bills.tenant_id`
- `user_bills.tenant_id` (`ON DELETE SET NULL`), `pending_proposals.tenant_id`, `testimonies.tenant_id`
- `legislator_contacts.tenant_id`, `usage_events.tenant_id` (both `ON DELETE SET NULL`)
- `bill_comments.tenant_id` (CASCADE — an org's comments go with it rather than becoming personal notes)

**→ `bills.id`**
- `user_bills.bill_id`, `org_bills.bill_id`, `status_updates.bill_id`
- `bill_tags.bill_id`, `user_bill_preferences.bill_id`
- `bill_versions.bill_id`, `committee_reports.bill_id`
- `pending_proposals.bill_id`, `testimonies.bill_id`
- `bill_introducers.bill_id`, `legislator_contacts.bill_id`, `bill_comments.bill_id`

**→ others**
- `bill_tags.tag_id` → `tags.id`
- `committee_chairs.committee_id` → `committees.id`
- `committee_chairs.legislator_id` → `legislators.id` (no cascade)
- `bill_introducers.legislator_id` → `legislators.id` (no cascade)

---

## Enumerated types

Postgres enums surfaced in `src/db/types.ts`:

- **`Sysrole`** — `sysadmin` | `user` (global role on `user.system_role`)
- **`OrgRole`** — `admin` | `worker` (per-org role on `members.org_role`)
- **`AiMisclassification`** — `false_negative` | `false_positive`
- **`BillStatus`** (Postgres type `bill_status`) — the full legislative
  pipeline. Values other than `unassigned` and the deferred ones appear as
  Kanban columns (see `src/lib/bills/kanban-columns.ts`); deferred values are
  mapped to a pipeline position for status derivation. Adding a value touches
  many files; see "Add a bill status" in the architecture guide:
  `unassigned`, `introduced`, `scheduled1`, `deferred1`, `waiting2`,
  `scheduled2`, `deferred2`, `waiting3`, `scheduled3`, `deferred3`,
  `crossoverWaiting1`, `crossoverScheduled1`, `crossoverDeferred1`,
  `crossoverWaiting2`, `crossoverScheduled2`, `crossoverDeferred2`,
  `crossoverWaiting3`, `crossoverScheduled3`, `crossoverDeferred3`,
  `passedCommittees`, `conferenceAssigned`, `conferenceScheduled`,
  `conferenceDeferred`, `conferencePassed`, `transmittedGovernor`, `vetoList`,
  `governorSigns`, `lawWithoutSignature`.
