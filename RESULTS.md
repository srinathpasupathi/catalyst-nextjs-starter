# Test results

I work on Catalyst at Zoho. These are the results of running this version on a live Catalyst project, with made-up messages.

## Setup

| | |
|---|---|
| Test date | 25 December 2026 |
| Catalyst environment | Development, India data centre |
| Next.js app | Slate, Next.js 16.4.6, built and run with Node.js 22 (v22.23.5) |
| Function | Advanced I/O, stack `node24` |
| Tools | Catalyst CLI 1.30.0, Node.js 24, npm |

One short session. The timings are observations, not a guarantee.

## From a clean copy to the first answer

| Step | Time |
|---|---|
| `npm run setup` | 4 s |
| `npm test` | 5 s |
| `catalyst init --org YOUR_ORG_ID -p YOUR_PROJECT_ID -ni` | 2 s |
| `catalyst deploy --only functions:guestbook_api` | 3 s |
| `catalyst deploy slate guestbook-web`, twice | about 85 s each |

The time to create the table and to add the variables isn't in here. Both were done through the Catalyst API, not in the console.

## The build

The first version of this repo used Next.js 16.5.3. It built locally but not on Slate:

```text
Next.js version : 16.5.3
OpenNext v3.9.14
Bundling image optimization function...
Could not resolve "@next/safe-image-optimization-freebsd-wasm/package.json"
Build ended with status: Failed
```

With 16.4.6 the build passed:

```text
Switched to Node.js 22
Route (app)
┌ ƒ /
├ ○ /_not-found
└ ƒ /api/messages
Build completed successfully!
```

`catalyst deploy --only slate:guestbook-web` ended with "Catalyst deploy complete!" for the build that failed, because it doesn't wait. `catalyst deploy slate guestbook-web` shows the failure.

## The page and the route handler

`SITE` is the Slate URL.

| Request | Answer |
|---|---|
| `GET /` before the variables were set | 200, "Not set up yet. Add GUESTBOOK_API_URL and GUESTBOOK_API_KEY ..." |
| `POST /api/messages` | 201 with the entry |
| The same request again | 200 with the same entry |
| The same `requestId` with another text | 409 |
| Empty name, wrong ID, broken JSON, 501 characters | 400 with a message |
| `Content-Type: text/plain` | 415 |
| A 20 kB body | 413 |
| `GET /api/messages` | 405 |
| `<script>` in a message | Shown as text |
| The form, in a browser | Saved, and still there after a reload |
| The function without a key, or with a wrong one | 401 |

- **New messages after a reload.** 10 of 10 new messages were in the HTML of the next visit. The page came with `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`.
- **A wrong key in Slate.** The page said that the function refused the key, and a POST answered 502.

## The same request, 20 times at once

20 POST requests with the same `requestId`, started together. Six rounds, the same result each time:

```text
same request 20 times at once -> {"200":19,"201":1}   different entry IDs: 1
```

## Variables, files and errors

These were checked with a temporary route and harmless marker values. They aren't part of this repo.

| Question | Result |
|---|---|
| Does a running app see a new variable? | No, not within a minute. After the next deploy, yes. |
| Are `web/.env` and an old `web/.next` uploaded? | Yes, both. The value from `.env` was in `process.env` on the server. |
| Can a visitor open `/.env` or the old `.next` file? | No, 404 |
| Are the key, the function's address or the marker values in the page or its 8 script and style files? | No |
| What happens to error answers? | 400, 404, 409, 413, 415 and 429 arrived unchanged. For 500, 502, 503 and 504, Slate sent its own HTML page. |

## The look

Looked at in a browser at 1280 and 375 pixels wide, in light and dark mode. Nothing was cut off and the page didn't scroll sideways.

## Not tested

- The console steps in the README, and the step that clears the App User permissions.
- Server Actions, ISR, middleware and image optimization. This app doesn't use them.
- Custom domains and the Production environment.
