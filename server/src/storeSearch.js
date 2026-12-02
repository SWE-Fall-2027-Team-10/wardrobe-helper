// Store search: finds clothing the user could buy.
// Products come from one of two places, and both are turned into the same shape (see makeProduct):
//   'live'  real store listings from Google Shopping through SerpApi. Used when SERPAPI_KEY is in server/.env.
//   'demo'  free sample catalogs (DummyJSON + Fake Store API). Needs no key. These are NOT real listings,
//           so the app labels them as sample products.
// The key stays on the server, so it never ends up inside the mobile app.

const CATEGORIES = ['Tops', 'Outerwear', 'Dresses', 'Shoes', 'Bags', 'Jewelry', 'Watches', 'Sunglasses'];
const GENDERS = ['women', 'men'];
const SORTS = ['relevance', 'price_asc', 'price_desc'];
const MAX_RESULTS = 40;
const TIMEOUT_MS = 8000;
const LIVE_TIMEOUT_MS = 20000; // SerpApi runs a real Google search, which can be slow
const DEMO_CACHE_MS = 60 * 60 * 1000; // sample catalogs rarely change
const LIVE_CACHE_MS = 10 * 60 * 1000; // repeating a search should not use up the SerpApi quota
const LIVE_CACHE_SIZE = 100;

// DummyJSON sells everything from laptops to groceries. Only these categories are clothing.
const DUMMYJSON_CATEGORIES = {
  'tops': 'Tops',
  'mens-shirts': 'Tops',
  'womens-dresses': 'Dresses',
  'mens-shoes': 'Shoes',
  'womens-shoes': 'Shoes',
  'womens-bags': 'Bags',
  'womens-jewellery': 'Jewelry',
  'mens-watches': 'Watches',
  'womens-watches': 'Watches',
  'sunglasses': 'Sunglasses',
};

// The sample catalogs rarely say what color something is, so these were written down by looking at the
// product photos. Without them "black jacket" finds nothing, even though there is a black jacket.
const DEMO_COLORS = {
  'fakestore-1': 'navy blue', 'fakestore-2': 'white black', 'fakestore-3': 'beige tan', 'fakestore-4': 'blue',
  'fakestore-15': 'purple', 'fakestore-16': 'black', 'fakestore-17': 'navy blue', 'fakestore-18': 'white',
  'fakestore-19': 'red', 'fakestore-20': 'purple',
  'dummyjson-83': 'blue black white', 'dummyjson-84': 'white black', 'dummyjson-85': 'red black',
  'dummyjson-86': 'blue white', 'dummyjson-87': 'green white', 'dummyjson-88': 'red black white',
  'dummyjson-89': 'white green', 'dummyjson-90': 'blue yellow white', 'dummyjson-91': 'white red',
  'dummyjson-92': 'white red', 'dummyjson-162': 'blue white', 'dummyjson-163': 'black white',
  'dummyjson-164': 'gray', 'dummyjson-165': 'green', 'dummyjson-166': 'black white', 'dummyjson-172': 'navy blue',
  'dummyjson-173': 'brown', 'dummyjson-174': 'light blue', 'dummyjson-175': 'white', 'dummyjson-176': 'black',
  'dummyjson-177': 'black', 'dummyjson-178': 'red', 'dummyjson-179': 'black', 'dummyjson-180': 'white',
  'dummyjson-181': 'red', 'dummyjson-185': 'black brown', 'dummyjson-186': 'black', 'dummyjson-187': 'gold beige',
  'dummyjson-188': 'black', 'dummyjson-189': 'red',
};

const COLOR_WORDS = new Set([
  'black', 'white', 'gray', 'red', 'blue', 'navy', 'green', 'yellow', 'orange', 'purple', 'pink',
  'brown', 'beige', 'tan', 'gold', 'silver',
]);

// ---- Men / women ----

const GENDER_WORDS = {
  women: /\b(women|womens|woman|womans|ladies|female)\b/i,
  men: /\b(men|mens|man|mans|male)\b/i, // \b means a whole word, so this does not match "women"
};
const GENDER_WORDS_IN_QUERY = /\b(women|woman|men|man|ladies|female|male)(['’]?s)?(?![a-z0-9])/gi;

// The gender some text names, or null when it names neither or both.
function genderOf(text) {
  const women = GENDER_WORDS.women.test(text);
  const men = GENDER_WORDS.men.test(text);
  if (women === men) return null;
  return women ? 'women' : 'men';
}

// The tab decides, so with Men picked "women's jacket" is searched as "jacket" for men.
const withoutGender = (q) => q.replace(GENDER_WORDS_IN_QUERY, ' ').replace(/\s+/g, ' ').trim();

// Items that name no gender (many watches and sunglasses) are shown under both.
function matchesGender(product, gender) {
  const named = genderOf(`${product.title} ${product.keywords}`)
    || (product.category === 'Dresses' ? 'women' : null); // the sample dresses often do not say
  return !named || named === gender;
}

// Only https links are passed on, so a bad listing can't make the app open something unexpected.
function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function makeProduct({ id, title, brand, category, price, imageUrl, store, url, keywords }) {
  return {
    id: String(id),
    title: String(title).trim(),
    brand: brand || null,
    category: category || null,
    price: typeof price === 'number' && Number.isFinite(price) ? price : null,
    image_url: httpsUrl(imageUrl),
    store,
    url: httpsUrl(url),
    keywords: keywords || '', // used for matching only; removed before the results are sent
  };
}

async function fetchJson(url, timeoutMs = TIMEOUT_MS) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  // The address is left out of the message on purpose: for SerpApi it contains the key.
  if (!response.ok) throw new Error(`Product service answered with status ${response.status}.`);
  return response.json();
}

// ---- Sample catalogs ----

async function loadDummyJson() {
  const data = await fetchJson('https://dummyjson.com/products?limit=0&select=title,brand,category,price,thumbnail,tags');
  return data.products
    .filter((p) => DUMMYJSON_CATEGORIES[p.category])
    .map((p) => makeProduct({
      id: `dummyjson-${p.id}`,
      title: p.title,
      brand: p.brand,
      // Some dresses are filed under "tops"
      category: /dress|frock|gown/i.test(p.title) ? 'Dresses' : DUMMYJSON_CATEGORIES[p.category],
      price: p.price,
      imageUrl: p.thumbnail,
      store: 'Sample catalog',
      keywords: [p.category, ...(p.tags || [])].join(' '),
    }));
}

function fakeStoreCategory(p) {
  if (p.category === 'jewelery') return 'Jewelry';
  if (/backpack|\bbag\b/i.test(p.title)) return 'Bags';
  if (/jacket|coat|windbreaker/i.test(p.title)) return 'Outerwear';
  return 'Tops';
}

async function loadFakeStore() {
  const products = await fetchJson('https://fakestoreapi.com/products');
  return products
    .filter((p) => p.category !== 'electronics')
    .map((p) => makeProduct({
      id: `fakestore-${p.id}`,
      title: p.title,
      category: fakeStoreCategory(p),
      price: p.price,
      imageUrl: p.image,
      store: 'Sample catalog',
      keywords: p.category,
    }));
}

let demoCache = { products: null, expires: 0 };

async function getDemoCatalog() {
  if (demoCache.products && demoCache.expires > Date.now()) return demoCache.products;
  // allSettled: if one catalog is down, the other one still works.
  const results = await Promise.allSettled([loadDummyJson(), loadFakeStore()]);
  const products = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (!products.length) {
    if (demoCache.products) return demoCache.products; // old results beat no results
    const error = new Error('Store search is unavailable right now. Please try again.');
    error.status = 502;
    throw error;
  }
  // Only remember a complete catalog, so a missing one is tried again next time.
  if (results.every((r) => r.status === 'fulfilled')) {
    demoCache = { products, expires: Date.now() + DEMO_CACHE_MS };
  }
  return products;
}

// "shirts" -> "shirt", "dresses" -> "dress", so plurals and singulars find the same things
function singular(word) {
  if (word === 'grey') return 'gray';
  if (/(ss|sh|ch|x)es$/.test(word)) return word.slice(0, -2);
  if (/[^s]s$/.test(word) && word.length > 3) return word.slice(0, -1);
  return word;
}

const queryWords = (q) =>
  q.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean).map(singular);

// Every word typed has to appear in the product. Matching starts at the beginning of a word so that
// "men" does not match "women". The exception is "shirt", which should also find "tshirt".
function matchesQuery(product, q) {
  const text = [product.title, product.brand, product.category, product.keywords, DEMO_COLORS[product.id]]
    .filter(Boolean).join(' ').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ');
  const words = queryWords(q);
  return words.length > 0 && words.every((w) => ` ${text}`.includes(` ${w}`) || (w === 'shirt' && text.includes(w)));
}

async function searchDemo({ q, category, gender }) {
  const all = await getDemoCatalog();
  const catalog = gender ? all.filter((p) => matchesGender(p, gender)) : all;
  const find = (text) =>
    catalog.filter((p) => (!category || p.category === category) && (!text || matchesQuery(p, text)));
  const products = find(q);

  // For "black jacket", also offer jackets in other colors. A color alone ("black") has nothing to
  // be similar to, unless a category was picked too.
  const words = queryWords(q);
  const rest = words.filter((w) => !COLOR_WORDS.has(w));
  let similar = [];
  if (rest.length < words.length && (rest.length || category)) {
    similar = find(rest.join(' ')).filter((p) => !products.includes(p));
  }
  return { products, similar };
}

// ---- Guessing a category from words ----

// The order matters: the first match wins, so "dress shoes" are Shoes and a "shirt dress" is a Dress.
// Bottoms is not one of the filters, but it is the right label for jeans saved to the wardrobe.
const CATEGORY_WORDS = [
  ['Watches', /\b(watch|watches|smartwatch)\b/i],
  ['Sunglasses', /\b(sunglasses|sun glasses)\b/i],
  ['Jewelry', /\b(necklaces?|earrings?|bracelets?|rings?|pendants?|jewell?e?ry)\b/i],
  ['Bags', /\b(hand)?bags?\b|\b(backpacks?|totes?|purses?|clutch|crossbody)\b/i],
  ['Shoes', /\b(shoes?|sneakers?|trainers?|boots?|booties|heels?|sandals?|loafers?|slippers?|flats|pumps|cleats)\b/i],
  ['Outerwear', /\b(jackets?|coats?|raincoats?|parkas?|blazers?|windbreakers?|puffers?|trench|anorak)\b/i],
  ['Dresses', /\b(dress|dresses|gowns?|frocks?|sundress|sundresses)\b/i],
  ['Bottoms', /\b(jeans?|pants?|trousers?|shorts|skirts?|leggings?|joggers?|chinos?|sweatpants)\b/i],
  ['Tops', /\b(shirts?|t-?shirts?|tees?|tops?|blouses?|hoodies?|sweaters?|sweatshirts?|polos?|tanks?|cardigans?|pullovers?)\b/i],
];

function guessCategory(text) {
  const match = CATEGORY_WORDS.find(([, words]) => words.test(text));
  return match ? match[0] : null;
}

// A found item's category. What was searched for wins when the title mentions it, so a jacket by
// "Thursday Boot Company" is Outerwear. It is also the backup for unclear titles ("Converse All Star").
function categoryFor(title, q) {
  const wanted = guessCategory(q);
  const mentioned = CATEGORY_WORDS.some(([name, words]) => name === wanted && words.test(title));
  return (mentioned ? wanted : guessCategory(title)) || wanted;
}

// ---- Live results (SerpApi's Google Shopping engine) ----

const liveCache = new Map();

async function searchLive({ q, category, gender, maxPrice }) {
  // Adding "Shoes" to "white sneakers" makes Google's results worse, so the category is only added
  // when the search does not already name that kind of item.
  const words = q && category && guessCategory(q) === category ? [q] : [q, category];
  if (gender) words.unshift(`${gender}'s`);
  if (!q && !category) words.push('clothing'); // only "men" or "women" was typed
  const query = words.filter(Boolean).join(' ');
  const cacheKey = `${query.toLowerCase()}|${maxPrice ?? ''}`;
  const cached = liveCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.products;

  const params = new URLSearchParams({
    engine: 'google_shopping', q: query, gl: 'us', hl: 'en', api_key: process.env.SERPAPI_KEY,
  });
  // Google only returns about 40 items, so the limit is sent along to get 40 that are cheap enough.
  if (maxPrice !== null) params.set('max_price', String(maxPrice));
  const data = await fetchJson(`https://serpapi.com/search.json?${params}`, LIVE_TIMEOUT_MS);
  // A failed search can still answer with status 200. (No results is not a failure.)
  if (data.search_metadata?.status === 'Error') throw new Error('SerpApi could not complete the search.');
  const products = (data.shopping_results || [])
    .filter((item) => item.title)
    .map((item, index) => makeProduct({
      id: `live-${item.product_id || index}-${index}`,
      title: item.title,
      category: category || categoryFor(item.title, q),
      price: item.extracted_price,
      imageUrl: item.thumbnail,
      store: item.source || 'Online store',
      url: item.product_link, // Google's page for the product, which lists the stores selling it
    }));

  if (liveCache.size >= LIVE_CACHE_SIZE) liveCache.delete(liveCache.keys().next().value); // drop the oldest
  liveCache.set(cacheKey, { products, expires: Date.now() + LIVE_CACHE_MS });
  return products;
}

// Google mixes in a few items for the other gender; drop the ones whose title says so.
const keepGender = (products, gender) =>
  gender ? products.filter((p) => [null, gender].includes(genderOf(p.title))) : products;

// ---- Shared ----

// Products without a price can't be compared, so a price limit hides them and sorting puts them last.
function filterAndSort(products, { maxPrice, sort }) {
  const list = products.filter((p) => maxPrice === null || (p.price !== null && p.price <= maxPrice));
  if (sort !== 'relevance') {
    const direction = sort === 'price_asc' ? 1 : -1;
    list.sort((a, b) => {
      if (a.price === null || b.price === null) return (a.price === null) - (b.price === null);
      return (a.price - b.price) * direction;
    });
  }
  return list;
}

// Returns { source: 'live' | 'demo', products, similar }.
// `similar` holds the same kind of item in other colors (sample catalog only).
async function searchStores({ q = '', category = null, gender = null, maxPrice = null, sort = 'relevance' }) {
  if (gender) q = withoutGender(q);
  let source = 'demo';
  let products = null;
  let similar = [];

  if (process.env.SERPAPI_KEY) {
    try {
      products = keepGender(await searchLive({ q, category, gender, maxPrice }), gender);
      source = 'live';
    } catch (e) {
      // Fall back to the samples. `source` tells the app, so samples are never shown as real listings.
      console.error('Live store search failed, using the sample catalog:', e.message);
    }
  }
  if (!products) ({ products, similar } = await searchDemo({ q, category, gender }));

  const prepare = (list) =>
    filterAndSort(list, { maxPrice, sort })
      .slice(0, MAX_RESULTS)
      .map(({ keywords, ...product }) => product);
  return { source, products: prepare(products), similar: prepare(similar) };
}

function clearCaches() {
  demoCache = { products: null, expires: 0 };
  liveCache.clear();
}

module.exports = { searchStores, matchesQuery, guessCategory, categoryFor, withoutGender, clearCaches, CATEGORIES, GENDERS, SORTS };
