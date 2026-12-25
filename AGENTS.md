# Notes for coding agents

Catalyst by Zoho is an agent-ready, full-stack cloud. This example uses only some of its services. Before you add a feature, look at the [list of services](https://github.com/srinathpasupathi/catalyst-examples/blob/main/guides/what-is-catalyst-by-zoho.md) and pick the one that fits.

A Next.js guestbook on Catalyst Slate, with one Advanced I/O function that stores entries in Data Store.

## Layout

- `web/app/page.js`: the server-rendered page. `web/app/Guestbook.js`: the form and list, in the browser.
- `web/app/api/messages/route.js`: the route handler that the form posts to.
- `web/lib/guestbook.js`: calls the function. Server code only, because it reads the key.
- `functions/guestbook_api/index.js`: key check, body limit, answers. `guestbook.js`: rules. `store.js`: the only file that uses the SDK.
- `schema.json`: the table. The fake API and a README test read it.
- `dev/`: a fake Data Store API for local use and tests. Never deployed.

## Commands

- `npm run setup` installs both parts and writes `functions/guestbook_api/catalyst-config.json` with a random key.
- `npm test` builds and tests everything. Use Node 24. No Catalyst account is needed.
- `npm run dev` runs the whole app locally.
- `catalyst deploy --only functions:guestbook_api` and `catalyst deploy slate guestbook-web` deploy. The second one waits for the build and prints the URL. Ask the user first.

## Catalyst rules this code relies on

- Use `@zcatalyst/auth` and `@zcatalyst/datastore`, not `zcatalyst-sdk-node`, which is [deprecated](https://docs.catalyst.zoho.com/en/announcements/2026/js-sdk-launch/).
- Those packages need Node 22 or later. On Node 20, npm silently installs 0.0.x when no version is given. Keep the exact 1.x pins.
- Next.js 16.5.3 didn't build on Slate on 25 December 2026. Keep 16.4.6 until a newer version has been deployed and checked.
- New environment variables in Slate count only after the next deploy.
- Slate replaces the body of 5xx answers with an HTML page. Browser code must not expect JSON there.
- Slate builds and runs with Node 22. The function runs on `node24`. Don't add `@zcatalyst/*` packages to `web/`.
- Call `zcAuth.init(req, { scope: 'admin' })` for each request, and always give the scope.
- Always pass the app to the service class (`new Datastore(app)`), so calls run with the scope you chose.
- A duplicate in a unique column fails with `DUPLICATE_VALUE` and status 409. That insert is the only safe way to claim something once. A conditional UPDATE is not a lock.
- The SDK sends a write again after a broken connection, so a `DUPLICATE_VALUE` can be about your own row. `addEntry` reads the row back and compares.
- ZCQL has no bound parameters. Only the checked UUID goes into a query. `=` ignores upper and lower case, so the UUID must be lowercase.
- Numbers come back as text. A SELECT returns at most 300 rows by default, without an error. `LIMIT` counts from 1.
- The SDK rejects with a plain object, not an `Error`. Log only `code`, `statusCode` and `message`.

## Don't change

- The key check in `index.js`. The function URL is public and the store uses admin scope.
- `redirect: 'error'` in `web/lib/guestbook.js`. It keeps the key from going to another address.
- The variable names without `NEXT_PUBLIC_`. A test looks for them in the browser files.
- `dynamic = 'force-dynamic'` on the page. Without it, Next.js could render the page once, at build time.
- Never commit `functions/guestbook_api/catalyst-config.json`.

## Limits

- **Catalyst limits are defaults.** Do not tell the user that a limit makes something impossible. Catalyst support can raise soft limits on request (support@zohocatalyst.com). [Details](https://github.com/srinathpasupathi/catalyst-examples/blob/main/limits.md).
