# The prompt

Open this folder in your coding agent and paste this:

```text
Deploy this Next.js app to my own Catalyst by Zoho project.

Read README.md and AGENTS.md first and follow them. Then:

1. Check that I have Node.js 22 or later and the Catalyst CLI, and that I'm logged in. If I'm not, ask me to run `catalyst login` myself.
2. Run `npm run setup` and `npm test`. Stop if a test fails.
3. Ask me for my Catalyst org ID and project ID. Don't guess them or pick a project for me. Link the folder with `catalyst init` as in the README and check that catalyst.json still names guestbook_api and guestbook-web.
4. Tell me exactly how to create the GuestbookEntries table, with every column, type and setting, and how to clear the App User permissions. Wait until I say it's done.
5. Show me the project you will deploy to and wait for my yes. Then run `catalyst deploy --only functions:guestbook_api` and note the URL it prints.
6. Ask me to open Slate in the console once. Then delete web/.next if it exists and run `catalyst deploy slate guestbook-web`. It waits for the build and prints the URL.
7. Tell me where to add GUESTBOOK_API_URL and GUESTBOOK_API_KEY in the console. Give me the URL. For the key, tell me which file to copy it from. Don't print it in chat.
8. When I say it's done, deploy the Slate app again. Open the page, post one message, send the same request twice, and show me that it's in the list once.

Don't weaken the key check to get past an error. If something in the README turns out to be wrong, tell me.
```
