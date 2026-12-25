'use strict';

// Builds the Next.js app and runs it with `next start`, in front of the real function.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { startFakeCatalyst, startFunction } = require('../dev/fake-catalyst');

const web = path.join(__dirname, '../web');
const next = path.join(web, 'node_modules/next/dist/bin/next');
const KEY = 'web-test-key-0123456789-0123456789-0123456789';
const running = [];
let fake;
let fn;
let site;

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

async function startSite(env) {
  const port = await freePort();
  const child = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', String(port)], {
    cwd: web, env: { ...process.env, GUESTBOOK_API_URL: '', GUESTBOOK_API_KEY: '', NEXT_TELEMETRY_DISABLED: '1', ...env },
  });
  running.push(child);
  const started = { url: `http://127.0.0.1:${port}`, log: '' };
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => { started.log += d; });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${started.url}/robots.txt`).then(() => true, () => false)) return started;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`next start did not answer:\n${started.log}`);
}

before(async () => {
  process.env.GUESTBOOK_API_KEY = KEY;
  fake = await startFakeCatalyst(require('../schema.json'));
  fn = await startFunction();
  // No guestbook variables here on purpose: the build must not need them or store them.
  const { GUESTBOOK_API_KEY, GUESTBOOK_API_URL, ...env } = process.env;
  const build = spawn(process.execPath, [next, 'build'], { cwd: web, env: { ...env, NEXT_TELEMETRY_DISABLED: '1' } });
  let output = '';
  for (const stream of [build.stdout, build.stderr]) stream.on('data', (d) => { output += d; });
  const code = await new Promise((resolve) => build.on('exit', resolve));
  assert.equal(code, 0, output);
  site = await startSite({ GUESTBOOK_API_URL: fn.url, GUESTBOOK_API_KEY: KEY });
});
after(async () => {
  for (const child of running) child.kill();
  await fn?.stop();
  await fake?.stop();
  // The Catalyst CLI would upload this folder.
  fs.rmSync(path.join(web, '.next'), { recursive: true, force: true });
});
beforeEach(() => {
  fake.tables.GuestbookEntries.rows.length = 0;
  fake.intercept = null;
});

const entry = (more) => ({ requestId: crypto.randomUUID(), name: 'Ada', message: 'Hello', ...more });
const post = (body, headers = { 'content-type': 'application/json' }, url = site.url) => fetch(`${url}/api/messages`, {
  method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body),
});
const page = async (url = site.url) => {
  const res = await fetch(url);
  return { status: res.status, headers: res.headers, html: await res.text() };
};

test('a saved message is in the HTML of the next visit, escaped', async () => {
  const res = await post(entry({ message: '<script>alert(1)</script>' }));
  assert.equal(res.status, 201);
  assert.equal((await res.json()).entry.name, 'Ada');
  const { status, headers, html } = await page();
  assert.equal(status, 200);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)'));
  assert.match(headers.get('cache-control'), /no-store/);
});

test('sending the same request again keeps one entry', async () => {
  const body = entry();
  assert.equal((await post(body)).status, 201);
  assert.equal((await post(body)).status, 200);
  assert.equal(fake.tables.GuestbookEntries.rows.length, 1);
});

test('refuses bad input with a message for the visitor', async () => {
  const empty = await post(entry({ name: ' ' }));
  assert.equal(empty.status, 400);
  assert.match((await empty.json()).message, /Name/);
  for (const body of ['{', 'null', '"text"']) assert.equal((await post(body)).status, 400);
  assert.equal((await post('x'.repeat(20_000))).status, 413);
  const inChunks = await fetch(`${site.url}/api/messages`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, duplex: 'half', body: ReadableStream.from(['x'.repeat(9_000), 'x'.repeat(11_000)].map((s) => Buffer.from(s))),
  });
  assert.equal(inChunks.status, 413);
  assert.equal((await post(entry(), { 'content-type': 'text/plain' })).status, 415);
});

test('tries once more when the function is busy', async () => {
  let first = true;
  fake.intercept = () => { if (!first) return null; first = false; return { status: 429, data: { error_code: 'TOO_MANY_REQUESTS' } }; };
  assert.equal((await post(entry())).status, 201);
  assert.equal(fake.tables.GuestbookEntries.rows.length, 1);
});

test('the key and the function address never reach the browser', async () => {
  const files = fs.readdirSync(path.join(web, '.next/static'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  assert.ok(files.length > 0);
  const code = files.map((f) => fs.readFileSync(path.join(f.parentPath, f.name), 'utf8')).join('\n');
  const { html } = await page();
  for (const text of [code, html]) assert.ok(!/GUESTBOOK_API|x-guestbook-key|server\/guestbook_api/.test(text) && !text.includes(KEY));
});

test('says what is missing when the variables are not set', async () => {
  const bare = await startSite({});
  const { status, html } = await page(bare.url);
  assert.equal(status, 200);
  assert.match(html, /Not set up yet\. Add GUESTBOOK_API_URL and GUESTBOOK_API_KEY/);
  assert.equal((await post(entry(), undefined, bare.url)).status, 502);
  assert.match(bare.log, /Could not save a message: 503 not_configured/);
});

test('explains a wrong key, and does not log it', async () => {
  const wrong = await startSite({ GUESTBOOK_API_URL: fn.url, GUESTBOOK_API_KEY: 'some-other-key' });
  assert.match((await page(wrong.url)).html, /The function refused the key/);
  assert.equal((await post(entry(), undefined, wrong.url)).status, 502);
  assert.ok(!wrong.log.includes('some-other-key'));
});

test('does not carry the key along a redirect', async (t) => {
  const seen = [];
  const other = http.createServer((req, res) => { seen.push(req.headers['x-guestbook-key']); res.end('{}'); });
  await new Promise((resolve) => other.listen(0, '127.0.0.1', resolve));
  const hop = http.createServer((req, res) => { res.writeHead(307, { location: `http://127.0.0.1:${other.address().port}/` }); res.end(); });
  await new Promise((resolve) => hop.listen(0, '127.0.0.1', resolve));
  t.after(() => { for (const server of [other, hop]) { server.close(); server.closeAllConnections(); } });
  const s = await startSite({ GUESTBOOK_API_URL: `http://127.0.0.1:${hop.address().port}/`, GUESTBOOK_API_KEY: KEY });
  assert.match((await page(s.url)).html, /could not be loaded/);
  assert.deepEqual(seen, []);
});
