'use strict';

// Makes catalyst-config.json with a new random key, unless you already have one.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const folder = path.join(__dirname, '../functions/guestbook_api');
const target = path.join(folder, 'catalyst-config.json');

if (fs.existsSync(target)) {
  console.log('Kept your functions/guestbook_api/catalyst-config.json.');
} else {
  const config = JSON.parse(fs.readFileSync(path.join(folder, 'catalyst-config.example.json'), 'utf8'));
  config.deployment.env_variables.GUESTBOOK_API_KEY = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(target, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  console.log('Wrote functions/guestbook_api/catalyst-config.json with a new key. Git ignores this file.');
}
