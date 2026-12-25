// Calls the guestbook function. Import this from server code only: it reads the key.

const TIMEOUT_MS = 10_000;

// Read when a request comes in, not when the app is built. The names have no NEXT_PUBLIC_
// prefix, so Next.js keeps them out of the browser code.
function config() {
  const url = process.env.GUESTBOOK_API_URL;
  const key = process.env.GUESTBOOK_API_KEY;
  const missing = [!url && 'GUESTBOOK_API_URL', !key && 'GUESTBOOK_API_KEY'].filter(Boolean);
  return { url, key, missing };
}

async function send(method, body) {
  const { url, key, missing } = config();
  if (missing.length) return { status: 503, body: { error: 'not_configured', missing } };
  const response = await fetch(url, {
    method,
    headers: { 'x-guestbook-key': key, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error', // never carry the key to another address
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { status: response.status, body: await response.json() };
}

// One retry, for a busy function or a broken connection. This is safe for POST too, because
// the function accepts each requestId only once.
async function call(method, body) {
  try {
    const first = await send(method, body);
    if (first.status !== 429) return first;
  } catch {
    // Try again below.
  }
  await new Promise((resolve) => setTimeout(resolve, 300));
  try {
    return await send(method, body);
  } catch (err) {
    console.error('Guestbook function unreachable:', err.name, err.message);
    return { status: 502, body: { error: 'unreachable' } };
  }
}

export const listEntries = () => call('GET');
export const addEntry = ({ requestId, name, message }) => call('POST', { requestId, name, message });
