'use strict';

// Runs the whole app on this machine: the fake Data Store, the real function and `next dev`.
// Entries live in memory and are gone when you stop it.
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const path = require('node:path');
const { startFakeCatalyst, startFunction } = require('./fake-catalyst');

async function main() {
  await startFakeCatalyst(require('../schema.json'));
  process.env.GUESTBOOK_API_KEY = crypto.randomBytes(32).toString('hex');
  const { url } = await startFunction();
  const web = path.join(__dirname, '../web');
  const next = spawn(process.execPath, [path.join(web, 'node_modules/next/dist/bin/next'), 'dev', '-H', '127.0.0.1', ...process.argv.slice(2)], {
    cwd: web,
    stdio: 'inherit',
    env: { ...process.env, GUESTBOOK_API_URL: url },
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => next.kill(signal));
  next.on('exit', (code) => process.exit(code ?? 0));
}

main();
