'use strict';

// The real function and the real Catalyst SDK, against the fake Data Store API.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const { startFakeCatalyst, startFunction } = require('../dev/fake-catalyst');

const KEY = 'test-key-0123456789-0123456789-0123456789';
let fake;
let fn;
let logs;
const realError = console.error;

before(async () => {
  fake = await startFakeCatalyst(require('../schema.json'));
  fn = await startFunction();
});
after(async () => {
  console.error = realError;
  await fn.stop();
  await fake.stop();
});
beforeEach(() => {
  process.env.GUESTBOOK_API_KEY = KEY;
  fake.tables.GuestbookEntries.rows.length = 0;
  fake.queries.length = 0;
  fake.calls.length = 0;
  fake.intercept = null;
  logs = [];
  console.error = (...args) => logs.push(args.join(' '));
});

async function call(method, body, headers = { 'x-guestbook-key': KEY }) {
  const res = await fetch(fn.url, { method, headers, body: typeof body === 'object' ? JSON.stringify(body) : body });
  return { status: res.status, body: await res.json() };
}
const entry = (more) => ({ requestId: crypto.randomUUID(), name: 'Ada', message: 'Hello', ...more });
const rows = () => fake.tables.GuestbookEntries.rows;
const isInsert = (c) => c.method === 'POST' && c.url.endsWith('/row');

test('saves an entry and lists the newest first, with numbers as numbers', async () => {
  const first = await call('POST', entry({ message: 'First' }));
  assert.equal(first.status, 201);
  assert.deepEqual(Object.keys(first.body.entry).sort(), ['createdMs', 'id', 'message', 'name']);
  assert.equal(typeof first.body.entry.createdMs, 'number');
  rows()[0].created_ms -= 1000;
  await call('POST', entry({ message: 'Second' }));
  const { status, body } = await call('GET');
  assert.equal(status, 200);
  assert.deepEqual(body.entries.map((e) => e.message), ['Second', 'First']);
  assert.equal(typeof body.entries[0].createdMs, 'number');
});

test('lists 50 entries at most', async () => {
  for (let i = 0; i < 60; i++) rows().push({ ROWID: String(i), author_name: 'n', entry_text: String(i), created_ms: i });
  const { body } = await call('GET');
  assert.equal(body.entries.length, 50);
  assert.equal(body.entries[0].message, '59');
});

test('refuses a missing or wrong key before it reads the Data Store', async () => {
  for (const headers of [{}, { 'x-guestbook-key': 'wrong' }, { 'x-guestbook-key': `${KEY}x` }]) {
    assert.equal((await call('GET', undefined, headers)).status, 401);
    assert.equal((await call('POST', entry(), headers)).status, 401);
  }
  assert.equal(fake.calls.length, 0);
});

test('refuses everyone when its own key is missing or short', async () => {
  for (const key of [undefined, '', 'replace-me']) {
    if (key === undefined) delete process.env.GUESTBOOK_API_KEY;
    else process.env.GUESTBOOK_API_KEY = key;
    const { status, body } = await call('GET', undefined, { 'x-guestbook-key': key ?? '' });
    assert.equal(status, 503);
    assert.equal(body.error, 'not_configured');
  }
});

test('refuses bad input', async () => {
  const bad = [
    entry({ name: '' }), entry({ name: '   ' }), entry({ name: 5 }), entry({ name: 'x'.repeat(61) }),
    entry({ message: undefined }), entry({ message: '\u0000' }), entry({ message: 'x'.repeat(501) }),
    entry({ requestId: undefined }), entry({ requestId: "' OR '1'='1" }), entry({ requestId: crypto.randomUUID().toUpperCase() }),
    [], 'not json', 'null', '"text"',
  ];
  for (const body of bad) assert.equal((await call('POST', body)).status, 400, JSON.stringify(body));
  assert.equal(rows().length, 0);
  assert.equal((await call('PUT', entry())).status, 405);
});

test('stops reading a large body, also without a Content-Length', async () => {
  const status = await new Promise((resolve, reject) => {
    const req = http.request(fn.url, { method: 'POST', headers: { 'x-guestbook-key': KEY } }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject);
    req.write('x'.repeat(6000));
    req.write('x'.repeat(6000));
    req.end();
  });
  assert.equal(status, 413);
});

test('keeps quotes, markup, emoji and line breaks as they are, outside ZCQL', async () => {
  const message = `it's <b>"fine"</b> '; DELETE FROM GuestbookEntries\n\u{1F44B}`;
  const saved = await call('POST', entry({ name: "O'Brien", message }));
  assert.equal(saved.body.entry.message, message);
  assert.equal(saved.body.entry.name, "O'Brien");
  await call('GET');
  assert.ok(fake.queries.every((q) => !q.includes('Brien') && !q.includes('DELETE')));
});

test('20 copies of one request at the same time give one entry', async () => {
  const body = entry();
  const results = await Promise.all(Array.from({ length: 20 }, () => call('POST', body)));
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(results.filter((r) => r.status === 200).length, 19);
  assert.equal(new Set(results.map((r) => r.body.entry.id)).size, 1);
  assert.equal(rows().length, 1);
});

test('a used requestId with another message is a conflict, not a success', async () => {
  const body = entry();
  await call('POST', body);
  assert.equal((await call('POST', { ...body, message: 'Other' })).status, 409);
  assert.equal(rows().length, 1);
});

test('an insert whose answer got lost still gives one entry and a success', async () => {
  let dropped = 0;
  fake.intercept = (c) => (isInsert(c) && dropped++ === 0 ? 'drop' : null);
  const { status, body } = await call('POST', entry());
  assert.equal(status, 200);
  assert.equal(body.entry.message, 'Hello');
  assert.equal(rows().length, 1);
  assert.ok(fake.calls.filter(isInsert).length >= 2, 'the SDK sent the insert again');
});

test('passes on 429, and hides other errors from the caller', async () => {
  fake.intercept = () => ({ status: 429, data: { error_code: 'TOO_MANY_REQUESTS', message: 'busy' } });
  assert.equal((await call('GET')).status, 429);
  fake.intercept = () => ({ status: 500, data: { error_code: 'INTERNAL', message: 'secret detail' } });
  const { status, body } = await call('GET');
  assert.equal(status, 500);
  assert.ok(!JSON.stringify(body).includes('secret detail'));
});

test('never logs headers or the key', async () => {
  fake.intercept = () => ({ status: 500, data: { error_code: 'INTERNAL', message: 'x' } });
  await call('POST', entry());
  assert.ok(logs.length > 0);
  assert.ok(!/fake-admin-token|x-zc-|test-key/.test(logs.join('\n')));
});

test('uses admin scope for every Data Store call', async () => {
  await call('POST', entry());
  await call('GET');
  assert.ok(fake.calls.length >= 2);
  for (const c of fake.calls) assert.match(c.headers.authorization, /fake-admin-token/);
});
