'use strict';

// The guestbook rules. No Catalyst calls in here.

const LIMITS = { name: 60, message: 500, list: 50 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// An error whose message is safe to show to the caller.
class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function text(value, label, max) {
  if (typeof value !== 'string') throw new ApiError(400, 'bad_request', `${label} is missing`);
  // Keep line breaks, drop other control characters.
  const clean = value.toWellFormed().replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim();
  if (!clean) throw new ApiError(400, 'bad_request', `${label} is empty`);
  if (clean.length > max) throw new ApiError(400, 'bad_request', `${label} is longer than ${max} characters`);
  return clean;
}

function parse(input) {
  if (input === null || typeof input !== 'object') throw new ApiError(400, 'bad_request', 'Send a JSON object');
  const { requestId } = input;
  if (typeof requestId !== 'string' || !UUID.test(requestId)) {
    throw new ApiError(400, 'bad_request', 'requestId must be a lowercase UUID');
  }
  return {
    requestId,
    name: text(input.name, 'Name', LIMITS.name).replace(/\n/g, ' '),
    message: text(input.message, 'Message', LIMITS.message),
  };
}

const listEntries = (store) => store.newest(LIMITS.list);

// The browser makes one requestId per message and sends it again when it retries. The unique
// column lets only one insert with that ID through, so a double click, a retry or a write that
// the SDK sent twice still gives one entry.
async function addEntry(openStore, input) {
  const { requestId, name, message } = parse(input);
  const store = await openStore();
  try {
    return { created: true, entry: await store.insert({ requestId, name, message, createdMs: Date.now() }) };
  } catch (err) {
    if (err?.code !== 'DUPLICATE_VALUE') throw err;
  }
  const entry = await store.findByRequest(requestId);
  if (entry && entry.name === name && entry.message === message) return { created: false, entry };
  throw new ApiError(409, 'conflict', 'This requestId was used for another message');
}

module.exports = { ApiError, LIMITS, addEntry, listEntries, parse };
