// Tests for store search. Run from the server folder with:  npm test
// fetch is replaced with a fake, so these never touch the internet, the database, or a real key.
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { searchStores, matchesQuery, guessCategory, categoryFor, withoutGender, clearCaches } = require('../src/storeSearch');

const realFetch = global.fetch;
const realKey = process.env.SERPAPI_KEY;

const dummyJson = {
  products: [
    { id: 1, title: 'Blue Check Shirt', brand: 'Acme', category: 'mens-shirts', price: 30, thumbnail: 'https://img.test/1.webp', tags: ["men's shirts"] },
    { id: 2, title: 'Red Gown', category: 'womens-dresses', price: 90, thumbnail: 'https://img.test/2.webp', tags: [] },
    { id: 3, title: 'Gaming Laptop', category: 'laptops', price: 900, thumbnail: 'https://img.test/3.webp', tags: [] },
    { id: 4, title: 'Gray Dress', category: 'tops', price: 40, thumbnail: 'https://img.test/4.webp', tags: [] },
  ],
};
const fakeStore = [
  { id: 1, title: 'Mens Cotton Jacket', category: "men's clothing", price: 56, image: 'https://img.test/5.png' },
  { id: 2, title: 'Hard Drive', category: 'electronics', price: 64, image: 'https://img.test/6.png' },
];
const serp = {
  shopping_results: [
    { title: 'Real Shirt', product_id: 'a', extracted_price: 25, source: 'Target', product_link: 'https://shop.test/a', thumbnail: 'https://img.test/a.jpg' },
    { title: 'Unsafe Shirt', product_id: 'b', source: 'Odd Shop', product_link: 'javascript:alert(1)', thumbnail: 'http://img.test/b.jpg' },
  ],
};

let calls;
let lastUrl;
let broken; // hosts that should fail
beforeEach(() => {
  clearCaches();
  delete process.env.SERPAPI_KEY;
  calls = [];
  broken = [];
  global.fetch = async (url) => {
    const { hostname } = new URL(url);
    calls.push(hostname);
    lastUrl = new URL(url);
    if (broken.includes(hostname)) return { ok: false, status: 500 };
    const body = { 'dummyjson.com': dummyJson, 'fakestoreapi.com': fakeStore, 'serpapi.com': serp }[hostname];
    return { ok: true, status: 200, json: async () => body };
  };
});
afterEach(() => {
  global.fetch = realFetch;
  if (realKey === undefined) delete process.env.SERPAPI_KEY;
  else process.env.SERPAPI_KEY = realKey;
});

const titles = (result) => result.products.map((p) => p.title);

test('finds matching products and ignores capital letters and plurals', async () => {
  assert.deepStrictEqual(titles(await searchStores({ q: 'BLUE shirts' })), ['Blue Check Shirt']);
});

test('"men" does not match "women"', () => {
  const dress = { title: 'Red Gown', category: 'Dresses', keywords: 'womens-dresses' };
  assert.strictEqual(matchesQuery(dress, 'men'), false);
  assert.strictEqual(matchesQuery(dress, "women's dresses"), true);
});

test('finds an item by a color its text never mentions, and offers other colors separately', async () => {
  // Fake Store product 16 is a black jacket, but its title does not say so.
  fakeStore.push({ id: 16, title: 'Moto Biker Jacket', category: "women's clothing", price: 30, image: 'https://img.test/7.png' });
  try {
    const black = await searchStores({ q: 'black jacket' });
    assert.deepStrictEqual(titles(black), ['Moto Biker Jacket']);
    assert.deepStrictEqual(black.similar.map((p) => p.title), ['Mens Cotton Jacket']);

    const pink = await searchStores({ q: 'pink jacket' });
    assert.deepStrictEqual(titles(pink), []);
    assert.strictEqual(pink.similar.length, 2);

    assert.deepStrictEqual((await searchStores({ q: 'jacket' })).similar, []); // no color, nothing to add
    assert.deepStrictEqual((await searchStores({ q: 'pink' })).similar, []); // only a color
    assert.deepStrictEqual((await searchStores({ q: 'black jacket', maxPrice: 40 })).similar, []); // limit applies
  } finally {
    fakeStore.pop();
  }
});

test('only clothing is returned', async () => {
  assert.deepStrictEqual(titles(await searchStores({ q: 'laptop' })), []);
  assert.deepStrictEqual(titles(await searchStores({ q: 'drive' })), []);
});

test('category filter works, including dresses filed under tops', async () => {
  assert.deepStrictEqual(titles(await searchStores({ category: 'Dresses' })), ['Red Gown', 'Gray Dress']);
  assert.deepStrictEqual(titles(await searchStores({ category: 'Outerwear' })), ['Mens Cotton Jacket']);
});

test('price limit and sorting', async () => {
  const result = await searchStores({ category: 'Dresses', sort: 'price_asc' });
  assert.deepStrictEqual(titles(result), ['Gray Dress', 'Red Gown']);
  assert.deepStrictEqual(titles(await searchStores({ category: 'Dresses', maxPrice: 50 })), ['Gray Dress']);
});

test('internal matching words are not sent to the app', async () => {
  const { products } = await searchStores({ q: 'shirt' });
  assert.ok(!('keywords' in products[0]));
});

test('the sample catalog is remembered between searches', async () => {
  await searchStores({ q: 'shirt' });
  await searchStores({ q: 'dress' });
  assert.strictEqual(calls.length, 2); // one per catalog, not two
});

test('still works when one sample catalog is down, and fails clearly when both are', async () => {
  broken = ['fakestoreapi.com'];
  assert.deepStrictEqual(titles(await searchStores({ q: 'shirt' })), ['Blue Check Shirt']);
  broken = ['fakestoreapi.com', 'dummyjson.com'];
  await assert.rejects(searchStores({ q: 'shirt' }), { status: 502 });
});

test('uses live results when a key is set, and drops unsafe links', async () => {
  process.env.SERPAPI_KEY = 'test-key';
  const { source, products } = await searchStores({ q: 'shirt', sort: 'price_asc' });
  assert.strictEqual(source, 'live');
  assert.deepStrictEqual(products.map((p) => p.url), ['https://shop.test/a', null]);
  assert.strictEqual(products[1].image_url, null);
  assert.strictEqual(products[1].price, null); // no price: listed last
});

test('sends the price limit to the live service and remembers repeated searches', async () => {
  process.env.SERPAPI_KEY = 'test-key';
  await searchStores({ q: 'black jacket', maxPrice: 40 });
  assert.strictEqual(lastUrl.searchParams.get('max_price'), '40');
  assert.strictEqual(lastUrl.searchParams.get('q'), 'black jacket');
  await searchStores({ q: 'Black Jacket', maxPrice: 40, sort: 'price_asc' });
  assert.strictEqual(calls.length, 1); // sorting again does not use up another search
});

test('men and women tabs only show matching sample items', async () => {
  fakeStore.push({ id: 90, title: 'Rain Jacket Women', category: "women's clothing", price: 40, image: 'https://img.test/8.png' });
  try {
    assert.deepStrictEqual(titles(await searchStores({ q: 'jacket' })), ['Mens Cotton Jacket', 'Rain Jacket Women']);
    assert.deepStrictEqual(titles(await searchStores({ q: 'jacket', gender: 'men' })), ['Mens Cotton Jacket']);
    assert.deepStrictEqual(titles(await searchStores({ q: 'jacket', gender: 'women' })), ['Rain Jacket Women']);
    // The tab wins over what was typed, and typing only the gender still works.
    assert.deepStrictEqual(titles(await searchStores({ q: "women's jacket", gender: 'men' })), ['Mens Cotton Jacket']);
    assert.ok(titles(await searchStores({ q: 'men', gender: 'men' })).includes('Blue Check Shirt'));
    assert.deepStrictEqual(titles(await searchStores({ category: 'Dresses', gender: 'men' })), []);
  } finally {
    fakeStore.pop();
  }
});

test('men and women tabs change the live search and drop items for the other gender', async () => {
  process.env.SERPAPI_KEY = 'test-key';
  serp.shopping_results.push({ title: "Women's Shirt", product_id: 'c', extracted_price: 9, source: 'Shop' });
  try {
    const men = await searchStores({ q: "women's shirt", gender: 'men' });
    assert.strictEqual(lastUrl.searchParams.get('q'), "men's shirt");
    assert.deepStrictEqual(titles(men), ['Real Shirt', 'Unsafe Shirt']);
    assert.ok(titles(await searchStores({ q: 'shirt', gender: 'women' })).includes("Women's Shirt"));
    assert.strictEqual(lastUrl.searchParams.get('q'), "women's shirt");
    await searchStores({ q: 'men', gender: 'men' });
    assert.strictEqual(lastUrl.searchParams.get('q'), "men's clothing");
  } finally {
    serp.shopping_results.pop();
  }
});

test('gender words are removed without harming other words', () => {
  assert.strictEqual(withoutGender("Men's black jacket"), 'black jacket');
  assert.strictEqual(withoutGender('womens shoes'), 'shoes');
  assert.strictEqual(withoutGender('mandarin collar shirt'), 'mandarin collar shirt');
});

test('guesses a category from the words in a name', () => {
  const examples = {
    "Old Navy Men's Water-Resistant Zip Bomber Jacket": 'Outerwear',
    'White Sneakers': 'Shoes',
    'Dress Shoes': 'Shoes',
    'Denim Shirt Dress': 'Dresses',
    'High-Rise Jeans': 'Bottoms',
    "Women's V-Neck T-Shirt": 'Tops',
    'Leather Watch': 'Watches',
    'Spring Break Special': null, // "ring" inside "Spring" is not jewelry
  };
  for (const [title, category] of Object.entries(examples)) assert.strictEqual(guessCategory(title), category, title);
});

test('what was searched for settles unclear titles', () => {
  assert.strictEqual(categoryFor('Thursday Boot Company Bomber Jacket', 'black jacket'), 'Outerwear');
  assert.strictEqual(categoryFor('Converse All Star', 'white sneakers'), 'Shoes');
  assert.strictEqual(categoryFor('Leather Belt Bag', 'black'), 'Bags');
  assert.strictEqual(categoryFor('Mystery Item', 'black'), null);
});

test('live items get a category, and it is only added to the search when needed', async () => {
  process.env.SERPAPI_KEY = 'test-key';
  const { products } = await searchStores({ q: 'shirt' });
  assert.strictEqual(products[0].category, 'Tops');
  await searchStores({ q: 'white sneakers', category: 'Shoes' });
  assert.strictEqual(lastUrl.searchParams.get('q'), 'white sneakers');
  await searchStores({ q: 'white', category: 'Shoes' });
  assert.strictEqual(lastUrl.searchParams.get('q'), 'white Shoes');
});

test('live service: an error inside a 200 answer falls back, but no results stays live', async () => {
  process.env.SERPAPI_KEY = 'test-key';
  const normalFetch = global.fetch;
  const answer = (body) => {
    global.fetch = async (url) =>
      new URL(url).hostname === 'serpapi.com' ? { ok: true, status: 200, json: async () => body } : normalFetch(url);
  };
  answer({ search_metadata: { status: 'Error' }, error: 'Please try again later.' });
  assert.strictEqual((await searchStores({ q: 'shirt' })).source, 'demo');
  answer({ search_metadata: { status: 'Success' }, error: "Google hasn't returned any results for this query." });
  const none = await searchStores({ q: 'shirt' });
  assert.strictEqual(none.source, 'live');
  assert.deepStrictEqual(none.products, []);
});

test('falls back to labeled sample products when the live service fails', async () => {
  process.env.SERPAPI_KEY = 'test-key';
  broken = ['serpapi.com'];
  const result = await searchStores({ q: 'shirt' });
  assert.strictEqual(result.source, 'demo');
  assert.deepStrictEqual(titles(result), ['Blue Check Shirt']);
});
