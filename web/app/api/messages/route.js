import { addEntry } from '../../../lib/guestbook';

const MAX_BODY = 10_000; // bytes

const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// Counts while reading, because a request may come without a Content-Length header.
async function readJson(request) {
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > MAX_BODY) return { tooLarge: true };
    text += decoder.decode(chunk, { stream: true });
  }
  try {
    return { data: JSON.parse(text + decoder.decode()) };
  } catch {
    return {};
  }
}

export async function POST(request) {
  // A form on another website can't send this content type without a CORS preflight.
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) {
    return reply(415, { message: 'Send JSON' });
  }
  const { data, tooLarge } = await readJson(request);
  if (tooLarge) return reply(413, { message: 'Your message is too large' });
  if (data === null || typeof data !== 'object') return reply(400, { message: 'Body is not valid JSON' });

  const { status, body } = await addEntry(data);
  if (status === 200 || status === 201) return reply(status, { entry: body.entry });
  if (status === 400 || status === 409) return reply(status, { message: body.message });
  if (status === 429) return reply(429, { message: 'The guestbook is busy. Try again in a moment.' });
  // 401 and 503 mean that this app is set up wrong. Say so in the log, not to the visitor.
  // Slate replaces the body of a 5xx answer with its own HTML page. The form handles that.
  console.error('Could not save a message:', status, body.error, body.missing ?? '');
  return reply(502, { message: 'Your message could not be saved. Try again later.' });
}
