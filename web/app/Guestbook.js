'use client';

import { useRef, useState } from 'react';

// Fixed format in UTC, so the server and the browser render the same text.
const time = (ms) => `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

export default function Guestbook({ initialEntries }) {
  const [entries, setEntries] = useState(initialEntries);
  const [state, setState] = useState({ busy: false, error: '', done: '' });
  const attempt = useRef({ content: null, requestId: null });

  async function submit(event) {
    event.preventDefault();
    if (state.busy) return;
    const form = event.currentTarget;
    const { name, message } = Object.fromEntries(new FormData(form));

    // Keep the ID when the same message is sent again after an error. It stops a message that
    // did arrive from being saved twice.
    const content = JSON.stringify([name, message]);
    if (attempt.current.content !== content) attempt.current = { content, requestId: crypto.randomUUID() };

    setState({ busy: true, error: '', done: '' });
    try {
      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestId: attempt.current.requestId, name, message }),
      });
      // On Slate, a 5xx answer has an HTML page as its body.
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.entry) throw new Error(body?.message ?? 'Your message could not be saved. Try again later.');
      setEntries((old) => [body.entry, ...old.filter((entry) => entry.id !== body.entry.id)]);
      attempt.current = { content: null, requestId: null };
      form.reset();
      setState({ busy: false, error: '', done: 'Thank you. Your message is in the guestbook.' });
    } catch (err) {
      const offline = err instanceof TypeError;
      setState({ busy: false, error: offline ? 'No answer from the server. Try again.' : err.message, done: '' });
    }
  }

  return (
    <>
      <form onSubmit={submit}>
        <label htmlFor="name">Name</label>
        <input id="name" name="name" required maxLength={60} autoComplete="name" />
        <label htmlFor="message">Message</label>
        <textarea id="message" name="message" required maxLength={500} rows={3} />
        <button type="submit" disabled={state.busy}>{state.busy ? 'Saving...' : 'Sign the guestbook'}</button>
        <p className="error" role="alert">{state.error}</p>
        <p className="done" role="status">{state.done}</p>
      </form>

      <h2>Messages</h2>
      {entries.length === 0 && <p>Nobody has signed yet.</p>}
      <ul>
        {entries.map((entry) => (
          <li key={entry.id}>
            <p className="message">{entry.message}</p>
            <p className="by">{entry.name}, <time dateTime={new Date(entry.createdMs).toISOString()}>{time(entry.createdMs)}</time></p>
          </li>
        ))}
      </ul>
    </>
  );
}
