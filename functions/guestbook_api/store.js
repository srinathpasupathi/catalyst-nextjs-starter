'use strict';

// The only file that talks to Catalyst.
const { zcAuth } = require('@zcatalyst/auth');
const { Datastore } = require('@zcatalyst/datastore');

const TABLE = 'GuestbookEntries';
const COLUMNS = 'ROWID, author_name, entry_text, created_ms';

// Data Store returns numbers as text.
const toEntry = (row) => ({
  id: String(row.ROWID),
  name: row.author_name,
  message: row.entry_text,
  createdMs: Number(row.created_ms),
});

async function createStore(req) {
  // Admin scope, because visitors don't sign in. index.js has checked the key by now.
  const app = await zcAuth.init(req, { scope: 'admin' });
  // Always pass the app to the service class, so calls run with the scope you chose.
  const datastore = new Datastore(app);

  async function select(rest) {
    const rows = await datastore.executeZCQLQuery(`SELECT ${COLUMNS} FROM ${TABLE} ${rest}`);
    return (rows || []).map((row) => toEntry(row[TABLE]));
  }

  return {
    // LIMIT counts from 1.
    newest: (count) => select(`ORDER BY created_ms DESC LIMIT 1,${Number(count)}`),
    async findByRequest(requestId) {
      // ZCQL has no bound parameters. Names and messages never go into a query, and this ID
      // may only hold hex digits and dashes.
      if (!/^[0-9a-f-]{36}$/.test(requestId)) throw new Error('Refused to put this value in a query');
      return (await select(`WHERE request_key = '${requestId}' LIMIT 1,1`))[0] || null;
    },
    async insert({ requestId, name, message, createdMs }) {
      const row = await datastore.table(TABLE).insertRow({
        request_key: requestId,
        author_name: name,
        entry_text: message,
        created_ms: createdMs,
      });
      return toEntry(row);
    },
  };
}

module.exports = { createStore };
