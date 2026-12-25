import Guestbook from './Guestbook';
import { listEntries } from '../lib/guestbook';

// Render on the server for every visit, so the page has the newest entries and reads the
// environment variables at that moment.
export const dynamic = 'force-dynamic';

const problems = {
  401: 'The function refused the key. GUESTBOOK_API_KEY has to be the same in Slate and in the function.',
  429: 'The guestbook is busy. Reload the page in a moment.',
};

export default async function Page() {
  const { status, body } = await listEntries();
  return (
    <main>
      <h1>Guestbook</h1>
      <p className="lead">Leave a short message. Everyone can read it.</p>
      {status === 200 ? (
        <Guestbook initialEntries={body.entries} />
      ) : (
        <p className="error" role="alert">
          {body.missing
            ? `Not set up yet. Add ${body.missing.join(' and ')} to the environment variables of this Slate app, then deploy again.`
            : problems[status] ?? 'The entries could not be loaded. Try again later.'}
        </p>
      )}
    </main>
  );
}
