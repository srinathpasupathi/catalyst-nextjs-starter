'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// Node 20 can install 0.0.x of these packages without an error.
test('the lockfile has 1.x of every @zcatalyst package', () => {
  const found = Object.entries(JSON.parse(read('functions/guestbook_api/package-lock.json')).packages)
    .filter(([name]) => name.includes('node_modules/@zcatalyst/'));
  assert.ok(found.length >= 2);
  for (const [name, { version }] of found) assert.match(version, /^1\./, name);
});

test('dependencies are pinned to exact versions', () => {
  for (const file of ['functions/guestbook_api/package.json', 'web/package.json']) {
    for (const version of Object.values(JSON.parse(read(file)).dependencies)) assert.match(version, /^\d+\.\d+\.\d+$/);
  }
});

// Slate could not build Next.js 16.5.3. Deploy a newer version yourself before you change this.
test('Next.js is a version that was built on Slate', () => {
  const lock = JSON.parse(read('web/package-lock.json'));
  assert.equal(lock.packages['node_modules/next'].version, '16.4.6');
});

test('every SDK call names its scope and gets the app', () => {
  const code = read('functions/guestbook_api/store.js');
  assert.match(code, /zcAuth\.init\(req, \{ scope: 'admin' \}\)/);
  assert.equal(code.match(/zcAuth\.init\(/g).length, 1);
  assert.deepEqual(code.match(/new Datastore\([^)]*\)/g), ['new Datastore(app)']);
});

test('the README has every column of schema.json', () => {
  const readme = read('README.md');
  for (const [table, columns] of Object.entries(JSON.parse(read('schema.json')))) {
    assert.ok(readme.includes(`\`${table}\``));
    for (const [name, { type, unique }] of Object.entries(columns)) {
      assert.ok(readme.includes(`| \`${name}\` | ${type} | yes | ${unique ? '**yes**' : 'no'} |`), name);
    }
  }
});

test('names match between catalyst.json, the function and the README commands', () => {
  const config = JSON.parse(read('catalyst.json'));
  const example = JSON.parse(read('functions/guestbook_api/catalyst-config.example.json'));
  assert.deepEqual(config.functions.targets, [example.deployment.name]);
  const readme = read('README.md');
  assert.ok(readme.includes(`catalyst deploy --only functions:${example.deployment.name}`));
  assert.ok(readme.includes(`catalyst deploy slate ${config.slate[0].name}`));
});
