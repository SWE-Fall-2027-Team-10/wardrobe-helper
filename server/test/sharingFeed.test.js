// Tests for the Community feed. Run from the server folder with:  npm test
// The database is replaced with a fake, so these never touch a real one.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const path = require('path');

let verified = true;
let shares = [];
let queries = [];
const fakeDb = {
  query: async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('FROM Sessions')) return [[{ user_id: 1, first_name: 'Test', verified }]];
    if (sql.includes('FROM Shared_Outfits')) return [shares.slice(0, params[params.length - 1])];
    if (sql.includes('FROM Outfit_Items')) {
      return [[
        { outfit_id: 10, clothing_id: 5, name: 'Hoodie', category: 'Tops', color: 'Gray', brand: 'Acme', image_url: 'https://img.test/a.png' },
        { outfit_id: 10, clothing_id: 6, name: 'Jeans', category: 'Bottoms', color: null, brand: null, image_url: 'http://img.test/b.png' },
      ]];
    }
    throw new Error(`Unexpected query: ${sql}`);
  },
};
const dbPath = path.join(__dirname, '..', 'src', 'db.js');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
const app = require('../src/index');

const share = (id, extra = {}) => ({
  share_id: id, outfit_id: 10, user_id: 2, outfit_name: 'Fall Walk', description: null,
  shared_at: '2026-11-20 10:00:00', first_name: 'Maya', last_name: 'Chen', ...extra,
});

let server;
let base;
before(() => new Promise((resolve) => {
  server = app.listen(0, () => {
    base = `http://127.0.0.1:${server.address().port}/api/sharing/feed`;
    resolve();
  });
}));
after(() => server.close());
beforeEach(() => {
  verified = true;
  shares = [share(7)];
  queries = [];
});

const get = async (query = '', token = 'token') => {
  const response = await fetch(base + query, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
  return { status: response.status, body: await response.json() };
};

test('needs a logged-in, verified account', async () => {
  assert.strictEqual((await get('', null)).status, 401);
  verified = false;
  assert.strictEqual((await get()).status, 403);
});

test('only asks the database for public outfits of verified users', async () => {
  await get();
  const { sql } = queries.find((q) => q.sql.includes('FROM Shared_Outfits'));
  assert.match(sql, /s\.visibility = 'public'/);
  assert.match(sql, /u\.verified = TRUE/);
});

test('shows a first name and last initial, and no private details', async () => {
  const { body } = await get();
  assert.deepStrictEqual(body.outfits[0], {
    share_id: 7, outfit_id: 10, outfit_name: 'Fall Walk', description: null, shared_at: '2026-11-20 10:00:00',
    owner_name: 'Maya C.', is_mine: false,
    items: [
      { clothing_id: 5, name: 'Hoodie', category: 'Tops', color: 'Gray', brand: 'Acme', image_url: 'https://img.test/a.png' },
      // not https, so the picture is left out
      { clothing_id: 6, name: 'Jeans', category: 'Bottoms', color: null, brand: null, image_url: null },
    ],
  });
  const { sql } = queries.find((q) => q.sql.includes('FROM Outfit_Items'));
  assert.doesNotMatch(sql, /c\.\*|size/); // clothing sizes stay private
});

test('marks your own outfits', async () => {
  shares = [share(7, { user_id: 1 })];
  assert.strictEqual((await get()).body.outfits[0].is_mine, true);
});

test('gives the next page only when there is one', async () => {
  assert.strictEqual((await get()).body.next_before, null);
  shares = Array.from({ length: 25 }, (_, i) => share(100 - i));
  const { body } = await get();
  assert.strictEqual(body.outfits.length, 20);
  assert.strictEqual(body.next_before, 81); // the last one shown
  await get('?before=81');
  assert.ok(queries.at(-2).params.includes(81));
});

test('rejects a bad page and handles an empty feed', async () => {
  for (const bad of ['abc', '0', '-1', '1.5', '1&before=2']) {
    assert.strictEqual((await get(`?before=${bad}`)).status, 400, bad);
  }
  shares = [];
  assert.deepStrictEqual((await get()).body, { outfits: [], next_before: null });
});
