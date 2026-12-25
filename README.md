# Next.js starter for Catalyst by Zoho Slate

Deploy a Next.js app on [Catalyst by Zoho](https://catalyst.zoho.com/): a small guestbook with a server-rendered page and a route handler on Slate, and its data in Data Store.

I work on Catalyst at Zoho. This is my own example, not an official Zoho product.

**About Catalyst by Zoho:** it is an [agent-ready, full-stack cloud](https://catalyst.zoho.com/). One project brings front-end hosting, functions, app hosting, databases, file storage, sign-in, jobs, events and AI services. Coding agents can work with it through [agent skills](https://catalyst.zoho.com/catalyst-agent-skills.html), an [MCP server](https://docs.catalyst.zoho.com/en/ai-toolkit/catalyst-mcp-server/overview/) and a [CLI mode without prompts](https://docs.catalyst.zoho.com/en/ai-toolkit/ni-cli/motivation/).

## Status

Measured on 25 December 2026 in the Development environment (India data centre), with Catalyst CLI 1.30.0 and Next.js 16.4.6:

- **Run live on Slate:** the build, the server-rendered page, the route handler, the form in a browser, retries, 20 copies of one request at once, bad input, a wrong key, and a search of the browser files for the key. Details are in [RESULTS.md](RESULTS.md).
- **Tested only locally:** a busy function, a redirect, and a lost answer from Data Store. There are 27 automated tests on Node.js 24. They build the app and run it with `next start`.
- **Not tested:** the console steps below (the table and the variables were set through the Catalyst API), custom domains, and the Production environment.

## How it works

```text
Browser
  |  GET /                 the page, rendered on the server
  |  POST /api/messages    a route handler
  v
web/                       Next.js 16 on Slate
  |  x-guestbook-key       a secret that only the two servers know
  v
functions/guestbook_api/   an Advanced I/O function
  v
Data Store                 the table GuestbookEntries
```

**Why is there a function?** The Catalyst SDK needs the headers that Catalyst adds to a request before it reaches a function or an AppSail app, and I found no public docs page that says a Next.js server on Slate gets them. So the function does the Data Store work, and the Next.js server calls it with a key that never reaches the browser.

## What Slate supports for Next.js

This is what the public docs said on 25 December 2026:

| Topic | What the docs say |
| --- | --- |
| Next.js | [Native support](https://docs.catalyst.zoho.com/en/slate/help/introduction/) |
| Memory for a running app | [128 MB to 2048 MB, 256 MB by default, for Next.js only](https://docs.catalyst.zoho.com/en/slate/help/memory/) |
| Environment variables | [Set in the console, read as `process.env.NAME`](https://docs.catalyst.zoho.com/en/slate/help/environment-variables/) |
| Node.js for the build | [22, or 20 (deprecated)](https://docs.catalyst.zoho.com/en/slate/help/monitor-deployment/#update-the-nodejs-runtime-of-an-app) |
| Server rendering, route handlers, Server Actions, ISR | Not described on the Slate help pages. Server rendering and a route handler worked in the live test of this repo. The README of a [Next.js starter in the Catalyst GitHub organization](https://github.com/catalystbyzoho/slate-nextjs-shopify-starter) lists all four for Slate. |
| Static export (`output: 'export'`) | No page about it. Slate also hosts plain static files. |

This app uses server rendering and one route handler. It doesn't use Server Actions, ISR, middleware or image optimization.

## Try it on your machine

You need Node.js 22 or later. I use 24. You don't need a Catalyst account for this part.

```bash
git clone https://github.com/srinathpasupathi/catalyst-nextjs-starter.git
cd catalyst-nextjs-starter
npm run setup    # installs both parts and makes a random key
npm run dev      # http://127.0.0.1:3000
```

`npm run dev` runs the real function against `dev/fake-catalyst.js`, a small stand-in that forgets everything when you stop it. `npm test` runs the tests.

## Deploy it

The quickest way is to open the repo in a coding agent and paste the prompt from [PROMPT.md](PROMPT.md).

To do it yourself, you need a Catalyst project and the Catalyst CLI (`npm install -g zcatalyst-cli`, then `catalyst login`).

1. Run `npm run setup` if you haven't yet. It writes the function's `catalyst-config.json`, which the deploy needs. Then link the folder to your project. This keeps the function and the app in `catalyst.json`. The project ID is in the [General settings](https://docs.catalyst.zoho.com/en/getting-started/set-up-a-catalyst-project/general-settings/) of your project, and the org ID is part of the [console URL](https://docs.catalyst.zoho.com/en/getting-started/catalyst-organizations/).

   ```bash
   catalyst init --org YOUR_ORG_ID -p YOUR_PROJECT_ID -ni
   ```

2. In the console, open **CloudScale > Data Store** and create the table `GuestbookEntries`:

   | Column | Type | Mandatory | Unique |
   | --- | --- | --- | --- |
   | `request_key` | Var Char | yes | **yes** |
   | `author_name` | Var Char | yes | no |
   | `entry_text` | Text | yes | no |
   | `created_ms` | BigInt | yes | no |

   In the table's [Scopes & Permissions](https://docs.catalyst.zoho.com/en/cloud-scale/help/data-store/scopes-and-permissions/), clear every permission of the **App User** role. Only the function needs the table, and it uses admin scope.

3. Deploy the function. The CLI prints its URL. You need it in step 5.

   ```bash
   catalyst deploy --only functions:guestbook_api
   ```

4. Open **Slate** in the console once and click **Start Exploring**. Then deploy the Next.js app:

   ```bash
   catalyst deploy slate guestbook-web
   ```

   The build takes one to two minutes. The CLI waits for it, shows its log and prints the app's URL. `catalyst deploy --only slate:guestbook-web` also works, but it doesn't wait: you see neither the URL nor a failed build. Open the URL. The page says that two variables are missing. That's expected.

5. In the console, open **Slate**, click the deployment, then open **Configuration > Environment Variables** ([docs](https://docs.catalyst.zoho.com/en/slate/help/environment-variables/)). Click **Add Variable** for each of these, and save:

   | Name | Value |
   | --- | --- |
   | `GUESTBOOK_API_URL` | the function URL from step 3 |
   | `GUESTBOOK_API_KEY` | the value in `functions/guestbook_api/catalyst-config.json` |

6. Run the command from step 4 again. The running app doesn't see new variables before that. Then reload the page and sign the guestbook.

## The API

```bash
SITE=https://YOUR_SLATE_URL

curl -X POST $SITE/api/messages -H 'Content-Type: application/json' \
  -d '{"requestId":"3f0c8a52-6a0e-4c4f-9a53-0c1d4a6f7b21","name":"Ada","message":"Hello"}'
```

| Status | Meaning |
| --- | --- |
| 201 | Saved. The entry is in the answer. |
| 200 | This request was saved before. Nothing was added. |
| 400, 413, 415 | The input is wrong, too large or not JSON. |
| 409 | This `requestId` belongs to another message. |
| 429 | Busy. Send the same request again. |
| 502 | The function can't be reached or is set up wrong. The Next.js server logs why. Slate replaces the body of a 5xx answer with its own HTML page. |

`requestId` is a new lowercase UUID for each message. Send the same one when you retry.

## Use it for your own Next.js app

- Copy `web/.catalyst/slate-config.toml` and `web/cli-config.json` into your app, and point `slate` in `catalyst.json` at its folder.
- Read server settings with `process.env` when a request comes in, not at the top of a file. Then the build works without them.
- Give secrets a name without `NEXT_PUBLIC_`. Next.js puts everything with that prefix into the browser code.
- Keep Data Store calls in the function. Call it from server components and route handlers, never from the browser.
- If your app has no server code, you could set `output: 'export'` and deploy the `out` folder as static files. This repo doesn't do that, so it's not tested here.

## Things that can catch you out

- **On Node 20, npm quietly installs an old SDK.** `npm install @zcatalyst/auth` gives you 0.0.4 instead of 1.0.1, because the 1.x packages ask for Node 22 or later. This repo pins exact versions, and the function runs on the `node24` stack.
- **Next.js 16.5.3 didn't build on Slate.** The build stopped with `Could not resolve "@next/safe-image-optimization-freebsd-wasm/package.json"`, even though this app has no images. 16.4.6 works, so this repo pins it. Before you update, deploy the new version and look at the build log. Measured on 25 December 2026 in the Development environment.
- **Slate replaces your 5xx answers.** With 500, 502, 503 or 504, the visitor gets an HTML error page from Slate and not your JSON. 4xx answers arrive as they are. So check for JSON in the browser before you read it. Measured on the same day.
- **Anyone can write in the guestbook.** There is no sign-in, no spam filter and no rate limit. Add them before you share the address widely.
- **`request_key` has to be unique.** That column is what stops a double click or a retry from saving a message twice.
- **The key in Slate and in the function must be the same.** If you change one, change the other. If they differ, the page says so.
- **The function's variables come from a file.** If `catalyst-config.json` has `env_variables`, a deploy replaces all variables of that function, also ones you added in the console. Measured on 25 December 2026 in the Development environment.
- **`slate-config.toml` counts only for the first deploy.** After that, change the build settings in the console.
- **The CLI uploads `.env` files and `web/.next`.** Version 1.30.0 leaves out `node_modules` and a few config files, nothing else. In the live test, a variable from an uploaded `web/.env` reached the running server. So keep secrets out of `web/`, and delete `web/.next` before you deploy if you ran `npm run dev`.
- **[Web cache](https://docs.catalyst.zoho.com/en/slate/help/cache/) is on by default in Slate.** This page is sent with `Cache-Control: no-store`, and in the live test each new message was there on the next visit. If you see old pages in your own app, check that header first.
- **`LIMIT` in ZCQL counts from 1.** `LIMIT 1,50` is the first page.
- **The page shows the newest 50 messages.** Older ones stay in the table.

## When not to use this

- Your site is static. Leave out the function and the key.
- You need users with their own data. Add [Catalyst Authentication](https://docs.catalyst.zoho.com/en/cloud-scale/help/authentication/introduction/) first.
- You want one deployment instead of two. Run Next.js on [AppSail](https://docs.catalyst.zoho.com/en/serverless/help/appsail/introduction/), where the [SDK is supported](https://docs.catalyst.zoho.com/en/serverless/help/appsail/implement-catalyst-sdk/). You then build and update the server yourself.

## Limits

Limits of Catalyst itself that this repo mentions are defaults or what one test project showed, not fixed ceilings. Catalyst support can raise soft limits on request: write to support@zohocatalyst.com with your project, the limit and the number you need. See [Catalyst limits and how to raise them](https://github.com/srinathpasupathi/catalyst-examples/blob/main/limits.md).

## Related examples

- [catalyst-crud-quickstart](https://github.com/srinathpasupathi/catalyst-crud-quickstart): start here: the smallest REST API with a database
- [catalyst-django-starter](https://github.com/srinathpasupathi/catalyst-django-starter): deploy a Django app, or move your own
- [catalyst-express-starter](https://github.com/srinathpasupathi/catalyst-express-starter): deploy an Express app, or move your own
- [catalyst-flask-starter](https://github.com/srinathpasupathi/catalyst-flask-starter): deploy a Flask app, or move your own

All examples, sorted by what you want to build: [catalyst-examples](https://github.com/srinathpasupathi/catalyst-examples).

## License

[MIT](LICENSE)
