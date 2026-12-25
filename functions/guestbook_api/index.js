'use strict';

const crypto = require('node:crypto');
const { ApiError, addEntry, listEntries } = require('./guestbook');
const { createStore } = require('./store');

const MAX_BODY = 10_000; // bytes
const MIN_KEY_LENGTH = 32;

const digest = (value) => crypto.createHash('sha256').update(value).digest();

// Only the Next.js server knows this key. The function URL itself is public, and the
// store below uses admin scope, so this check is what protects the table.
function checkKey(req) {
  const expected = process.env.GUESTBOOK_API_KEY || '';
  if (expected.length < MIN_KEY_LENGTH) throw new ApiError(503, 'not_configured', 'The function has no usable GUESTBOOK_API_KEY');
  const given = req.headers['x-guestbook-key'] || '';
  if (!crypto.timingSafeEqual(digest(given), digest(expected))) throw new ApiError(401, 'unauthorized', 'Wrong or missing key');
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new ApiError(413, 'too_large', 'Request is too large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'bad_request', 'Body is not valid JSON');
  }
}

async function route(req) {
  checkKey(req);
  if (req.method === 'GET') return { status: 200, body: { entries: await listEntries(await createStore(req)) } };
  if (req.method === 'POST') {
    const input = await readJson(req);
    const { created, entry } = await addEntry(() => createStore(req), input);
    return { status: created ? 201 : 200, body: { entry } };
  }
  throw new ApiError(405, 'method_not_allowed', 'Use GET or POST');
}

function toResponse(err) {
  if (err instanceof ApiError) return { status: err.status, body: { error: err.code, message: err.message } };
  // Log chosen fields only. An SDK error is a plain object and can hold request headers.
  console.error('Request failed:', JSON.stringify({ code: err?.code, statusCode: err?.statusCode, message: String(err?.message).slice(0, 300) }));
  if (err?.statusCode === 429) return { status: 429, body: { error: 'busy', message: 'Too many requests, try again' } };
  return { status: 500, body: { error: 'internal', message: 'Something went wrong' } };
}

module.exports = async (req, res) => {
  const { status, body } = await route(req).catch(toResponse);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};
