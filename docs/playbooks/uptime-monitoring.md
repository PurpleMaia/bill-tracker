# Uptime monitoring

How we find out the site is down, and what to do when the alert arrives.

## How it works

[Better Stack](https://betterstack.com) calls `GET /api/health` on each
environment from outside our infrastructure and emails the project lead when
the check fails. It runs off our servers on purpose: a monitor on the Dokku host
would go down with the app it watches.

| Environment | URL checked |
|---|---|
| Production | `https://bill-tracker-next.purplemaia.org/api/health` |
| Dev | `https://dev-bill-tracker.purplemaia.org/api/health` |

The endpoint (`src/app/api/health/route.ts`) is public and unauthenticated. It
runs one cheap query against Postgres and reports only ok or down:

| Response | Meaning |
|---|---|
| `200 {"status":"ok","database":"ok"}` | The app is serving requests and can query the database |
| `503 {"status":"down","database":"down"}` | The app is running but Postgres is unreachable, or took longer than 5 seconds |
| No response, timeout, or a 502/504 from the proxy | The app itself is down or not reachable |

## Monitor settings

Keep both monitors configured the same way:

- **Check:** the URL above, expecting HTTP status 200.
- **Alert after:** two consecutive failed checks, so one dropped request does
  not send an email.
- **Notify:** email to the project lead, on failure and again on recovery.
- **Access:** Better Stack is given the public URL only. It holds no API keys,
  database credentials or app login. Keep two-factor sign-in on for the account.

If you change a setting in Better Stack, update this page.

## When an alert fires

1. Open the health URL in a browser to confirm, and note which of the three
   responses above you get.
2. **503:** the database is the problem. Check that Postgres is running and
   accepting connections. A full connection cap (`too many clients already`)
   is the usual cause on the shared server; see the scraper repository's
   `docs/deployment-config.md`, section 3.
3. **No response or a proxy error:** the app is the problem. On the Dokku host,
   check the app's status and logs (`dokku ps:report <app>`,
   `dokku logs <app>`), and whether a deploy or its `predeploy` migration just
   failed. The apps are `bill-tracker-next` (production) and `bill-tracker-dev`.
4. Wait for the recovery email before treating it as fixed.

## What this does not catch

- **Stale bill data.** If the scraper stops running, the site stays up and the
  check stays green while the bills go out of date.
- **The scraper app.** It has no health endpoint and no monitor yet.
- **Broken pages.** The check proves the server and database respond, not that
  any particular page renders.
