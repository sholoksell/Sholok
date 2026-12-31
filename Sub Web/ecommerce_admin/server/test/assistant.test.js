// node --test test/assistant.test.js   (mock database and mock AI providers; no network, no MySQL)
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');

// lib modules require the real pool; give them an inert one.
const load = Module._load;
Module._load = function (request, ...rest) { return /(^|\/)db$/.test(request) ? {} : load.call(this, request, ...rest); };

const nlu = require('../lib/assistant/nlu');
const K = require('../lib/assistant/knowledge');
const { createCatalog } = require('../lib/assistant/catalog');
const { createProviders } = require('../lib/assistant/providers');
const { createAgent, amountsVerified } = require('../lib/assistant/agent');
const { validImage, createLimiter } = require('../routes/assistant');

const product = (id, name, category_id, price, stock = 5, extra = {}) => ({ id, name, name_bn: null, slug: `p-${id}`, category_id, regular_price: String(price), sale_price: null, stock, thumbnail: `/uploads/p${id}.jpg`, description: '', ...extra });
const PRODUCTS = [
  product(1, 'Dinar Digital Printed Lawn', 3, 2400),
  product(2, 'Supreme Digital Lawn', 3, 2000),
  product(3, 'Lavish Chiffon 3Pcs', 3, 3600, 0),
  product(4, 'Fresh fruit basket', 4, 350),
  product(5, 'Wired Headphone', 5, 900, 5, { thumbnail: '/uploads/missing.jpg' }),
];
const CATEGORIES = [
  { id: 1, name: "Women's Clothing", parent_id: null }, { id: 3, name: 'Lawn', parent_id: 1 },
  { id: 2, name: 'Grocery', parent_id: null }, { id: 4, name: 'Fruits & Vegetables', parent_id: 2 },
  { id: 5, name: 'Accessories', parent_id: null },
];
const queries = [];
const db = {
  async query(sql, params = []) {
    queries.push(sql);
    if (/FROM products/.test(sql)) return [PRODUCTS.filter(p => !/p\.id IN/.test(sql) || params[0].includes(p.id))];
    if (/FROM categories/.test(sql)) return [CATEGORIES];
    if (/FROM delivery_area_assignments WHERE division IS NOT NULL/.test(sql)) return [[{ division: 'Dhaka', district: 'Dhaka' }]];
    if (/FROM orders/.test(sql)) return [params[0] === 'ORD-12345' && params[1] === '1712345678' ? [{ order_number: 'ORD-12345', status: 'shipped' }] : []];
    return [[]];
  },
};
const priceLines = async ({ lines }) => lines.map(({ product: p }) => ({ productId: p.id, unitPrice: p.id === 2 ? 1800 : Number(p.regular_price) }));
const catalog = createCatalog({ db, priceLines, fileExists: f => !f.endsWith('missing.jpg') });
const noAI = createProviders({ env: {} });
const agent = createAgent({ db, catalog, providers: noAI });

test('budgets in English, Bangla and Banglish', () => {
  assert.equal(nlu.parseBudget('laptop under ৳60,000').max, 60000);
  assert.equal(nlu.parseBudget('আমার ১৫ হাজার টাকার মধ্যে ভালো ফোন লাগবে').max, 15000);
  assert.equal(nlu.parseBudget('3000 takar moddhe lawn dekhan').max, 3000);
  assert.equal(nlu.parseBudget('phone under 20k').max, 20000);
  assert.deepEqual([nlu.parseBudget('2000 to 3000 taka').min, nlu.parseBudget('2000 to 3000 taka').max], [2000, 3000]);
});

test('reply language follows the sentence, not the currency word', () => {
  assert.equal(nlu.detectLanguage('Show me a lawn dress under 2500 taka'), 'en');
  assert.equal(nlu.detectLanguage('3000 takar moddhe jama dekhan'), 'bn');
});

test('calculations are deterministic and do not eval', () => {
  assert.equal(nlu.calculate('15% of 2400').result, '360');
  assert.equal(nlu.calculate('20% discount on 2,500').result, '2,000');
  assert.equal(nlu.calculate('২৪০০ এর ১০%').result, '240');
  assert.equal(nlu.calculate('(12+8)*5').result, '100');
  assert.equal(nlu.calculate('process.exit(1)'), null);
  assert.equal(nlu.calculate('01712345678'), null);
  assert.equal(nlu.calculate('phone under 20000'), null);
});

test('search uses live price and never substitutes another product type', async () => {
  const lawn = await catalog.search({ query: 'lawn under 2200' });
  assert.deepEqual(lawn.products.map(p => p.id), [2]);
  assert.equal(lawn.products[0].price, 1800);
  assert.equal(lawn.products[0].discountPercent, 10);
  assert.equal(lawn.products[0].url, 'https://shopping.sholok.com/product/p-2');
  for (const query of ['smartphone under 20000', 'gaming mouse', 'smartwatch for women', 'refrigerator', 'phone']) {
    assert.equal((await catalog.search({ query })).total, 0, query);
  }
  assert.equal((await catalog.search({ query: 'headphone' })).products[0].image, null, 'missing file gives no image');
  assert.equal((await catalog.search({ query: 'ফল' })).products[0].id, 4);
});

test('agent: follow-up keeps the budget; no-match is honest; images are each product\'s own', async () => {
  const first = await agent({ message: 'I need a dress under 3000' });
  assert.ok(first.products.length && first.products.every(p => p.price <= 3000));
  first.products.forEach(p => assert.equal(p.image, `/uploads/p${p.id}.jpg`));
  const second = await agent({ message: 'show lawn', prefs: first.prefs });
  assert.equal(second.prefs.budgetMax, 3000);
  const none = await agent({ message: 'আমার ১৫ হাজার টাকার মধ্যে ভালো ফোন লাগবে' });
  assert.equal(none.products.length, 0);
  assert.match(none.reply, /নেই/);
  assert.equal((await agent({ message: 'explain photosynthesis' })).type, 'unavailable');
});

test('a general question or "show all" after a search is not treated as a brand', async () => {
  const first = await agent({ message: 'lawn dress under 3000' });
  assert.equal((await agent({ message: 'explain gravity', prefs: first.prefs })).type, 'unavailable');
  assert.ok((await agent({ message: 'show all products', prefs: first.prefs })).products.length);
  assert.ok((await agent({ message: 'Show me all products', prefs: first.prefs })).products.length);
});

test('compare shows Not available instead of guessing', async () => {
  const r = await agent({ compareIds: [1, 2] });
  assert.equal(r.products.length, 2);
  assert.deepEqual(r.comparison.find(x => x.label === 'Warranty').values, [null, null]);
});

test('order status needs both number and phone', async () => {
  assert.match((await agent({ message: 'track my order' })).reply, /phone/);
  assert.match((await agent({ message: 'track order ORD-12345 01712345678' })).reply, /shipped/);
  assert.match((await agent({ message: 'track order ORD-12345 01999999999' })).reply, /No order matches/);
  assert.equal(K.redact('call 01712345678 or a@b.com'), 'call [phone] or [email]');
});

const reply = body => ({ ok: true, json: async () => ({ choices: [{ message: body }] }), headers: { get: () => null } });
const fail = status => ({ ok: false, status, headers: { get: () => null } });

test('Gemini first; Groq only when Gemini fails; only free models', async () => {
  const calls = [];
  const env = { GEMINI_API_KEY: 'g', GROQ_API_KEY: 'q', ASSISTANT_GEMINI_MODEL: 'gemini-4-carbon' };
  const providers = createProviders({ env, fetchImpl: async (url, init) => {
    calls.push([url, JSON.parse(init.body).model]);
    return url.includes('googleapis') ? fail(429) : reply({ content: 'ok' });
  } });
  assert.equal((await providers.complete({ messages: [] })).provider, 'groq');
  assert.equal(calls[0][1], 'gemini-3.5-flash-lite');
  calls.length = 0;
  await providers.complete({ messages: [] });
  assert.equal(calls.length, 1, 'exhausted provider is skipped during cooldown');
});

test('daily cap stops requests; nothing else is called', async () => {
  let n = 0;
  const providers = createProviders({ env: { GEMINI_API_KEY: 'g', ASSISTANT_GEMINI_DAILY: '1' }, fetchImpl: async () => { n++; return reply({ content: 'hi' }); } });
  assert.ok(await providers.complete({ messages: [] }));
  assert.equal(await providers.complete({ messages: [] }), null);
  assert.equal(n, 1);
});

test('tool calling returns server cards and drops invented prices', async () => {
  let step = 0;
  const providers = createProviders({ env: { GEMINI_API_KEY: 'g' }, fetchImpl: async () => (step++ === 0
    ? reply({ content: null, tool_calls: [{ id: 't1', type: 'function', function: { name: 'search_products', arguments: '{"query":"lawn"}' } }] })
    : reply({ content: 'Special price only ৳999! ![x](https://evil.example/x.jpg)' })) });
  const r = await createAgent({ db, catalog, providers })({ message: 'show me lawn' });
  assert.ok(r.products.length);
  assert.doesNotMatch(r.reply, /999|evil/);
  assert.ok(amountsVerified('৳1,800', '{"price":1800}'));
  assert.ok(!amountsVerified('৳1,700', '{"price":1800}'));
});

test('uploads and rate limits', () => {
  const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]).toString('base64')}`;
  assert.ok(validImage(jpeg));
  assert.ok(!validImage('data:image/png;base64,' + Buffer.from('not a png....').toString('base64')));
  assert.ok(!validImage('data:text/html;base64,PGI+'));
  assert.ok(!validImage(jpeg + 'A'.repeat(800 * 1024)));
  const limit = createLimiter({ m: { max: 2, windowMs: 1000 } });
  assert.equal(limit('a', 'm') + limit('a', 'm'), 0);
  assert.ok(limit('a', 'm') > 0);
});

test('photo search: same photo, look-alike threshold, unreadable file', async () => {
  const Jimp = require('jimp');
  const { createVisual, describe: features, measure, verdict } = require('../lib/assistant/visual');
  const picture = colour => new Promise((done, fail) => new Jimp(120, 160, colour, (e, img) => {
    if (e) return fail(e);
    img.scan(30, 30, 60, 90, function (x, y, i) { this.bitmap.data[i] = (x * 4) % 255; this.bitmap.data[i + 1] = 40; });
    img.getBuffer(Jimp.MIME_JPEG, (err, b) => (err ? fail(err) : done(b)));
  }));
  const [red, green] = [await picture(0xaa1111ff), await picture(0x11aa55ff)];
  assert.equal(verdict(measure(await features(red), await features(red))), 'same');
  assert.equal(verdict(measure(await features(red), await features(green))), null);
  const visual = createVisual({ load: input => features(input === __filename ? red : input) });
  assert.deepEqual((await visual.match(red, [{ id: 7, file: __filename }])).map(m => [m.id, m.level]), [[7, 'same']]);
  const withPhotos = createAgent({ db, catalog, providers: noAI, visual: { match: async () => [{ id: 2, level: 'same' }] } });
  const found = await withPhotos({ image: 'data:image/jpeg;base64,AAAA' });
  assert.deepEqual(found.products.map(p => [p.id, p.price]), [[2, 1800]]);
  const broken = createAgent({ db, catalog, providers: noAI, visual: createVisual() });
  assert.equal((await broken({ image: 'data:image/jpeg;base64,AAAA' })).type, 'unavailable');
});

test('universal assistant: knowledge, translation, other sites, photo follow-up', async () => {
  const web = {
    wikipedia: async () => ({ title: 'Photosynthesis', extract: 'Plants make food from light.', url: 'https://en.wikipedia.org/wiki/Photosynthesis' }),
    translate: async (text, to) => `${to}:${text}`,
    shoppingLinks: q => [{ title: q, url: `https://example.test/?q=${q}` }],
  };
  const offline = createAgent({ db, catalog, providers: noAI, web });
  const fact = await offline({ message: 'What is photosynthesis?' });
  assert.match(fact.reply, /Plants make food/);
  assert.equal(fact.links[0].url, 'https://en.wikipedia.org/wiki/Photosynthesis');
  assert.equal((await offline({ message: 'translate to Bangla: good morning' })).reply, 'bn:good morning');
  assert.equal((await offline({ message: 'show this phone on other websites' })).links.length, 1);
  const { createWeb } = require('../lib/assistant/web');
  const fallback = createWeb({ fetchImpl: async url => (url.includes('googleapis') ? { ok: false, status: 429 } : { ok: true, json: async () => ({ responseStatus: 200, responseData: { translatedText: 'সুপ্রভাত' } }) }) });
  assert.equal(await fallback.translate('good morning', 'bn'), 'সুপ্রভাত');
  assert.equal((await offline({ message: 'অন্য ওয়েবসাইটে একটি ভালো স্মার্টফোন খুঁজে দেখাও' })).links[0].title, 'স্মার্টফোন');
  const about = await offline({ message: 'এই প্রোডাক্ট সম্পর্কে বিস্তারিত বলো', contextImage: 'data:image/jpeg;base64,AAAA' });
  assert.equal(about.products.length, 0);
  assert.doesNotMatch(about.reply, /Women|Currently available/);
  const afterPhoto = await offline({ message: 'What is photosynthesis?', contextImage: 'data:image/jpeg;base64,AAAA' });
  assert.match(afterPhoto.reply, /Plants make food/);
  const none = await offline({ message: 'show me a laptop' });
  assert.doesNotMatch(none.reply, /Currently available/);

  const sent = [];
  const ai = { available: () => [{ name: 'gemini' }], complete: async request => { sent.push(request); return { provider: 'gemini', message: { content: 'It looks like a phone. A typical one costs ৳20000.' } }; } };
  const online = createAgent({ db, catalog, providers: ai, web, visual: { match: async () => [] } });
  const photo = await online({ image: 'data:image/jpeg;base64,AAAA', message: 'what is this?' });
  assert.match(photo.reply, /looks like a phone[\s\S]*no matching product photo at Sholok/);
  const follow = await online({ message: 'what colour is it?', contextImage: 'data:image/jpeg;base64,BBBB' });
  assert.equal(sent.at(-1).messages.at(-1).content[1].image_url.url, 'data:image/jpeg;base64,BBBB');
  assert.match(follow.reply, /৳20000/);
});

test('the assistant only ever reads', () => {
  assert.ok(queries.every(q => /^\s*SELECT/i.test(q)), 'no writes');
});

test('Banglish is answered in Bangla, English stays English', () => {
  for (const m of ['amar ekta phone lagbe', 'ei product er dam koto?', 'details bolo', 'order kivabe korbo?', 'eta ki stock e ache', 'vlo lawn dekhao',
    'ferot dewa jabe?', 'dhaka te delivery charge koto', 'kom dame kichu ase?', 'size ki ki ache', 'amk ekta jama dekhan', 'warranty ache naki']) {
    assert.equal(nlu.detectLanguage(m), 'bn', m);
  }
  for (const m of ['Show me a lawn dress under 2500 taka', 'What is the price of this?', 'How do I order?', 'translate in english: ami bhalo achi please']) {
    assert.equal(nlu.detectLanguage(m), 'en', m);
  }
  assert.equal(nlu.detectLanguage('lawn', 'auto', 'bn'), 'bn');
});

test('follow-up questions are answered from the record of the product on screen', async () => {
  const list = await agent({ message: 'lawn dekhan' });
  assert.ok(list.products.length > 1);
  assert.deepEqual(list.prefs.seen, list.products.map(p => p.id));
  const which = await agent({ message: 'details bolo', prefs: list.prefs });
  assert.match(which.reply, /কোনটির/);
  const first = await agent({ message: '১ নম্বরটার বিস্তারিত বলো', prefs: list.prefs });
  assert.equal(first.prefs.focus, list.products[0].id);
  assert.match(first.reply, /যে তথ্য দেওয়া নেই/);
  assert.ok(first.reply.includes(list.products[0].url));
  const price = await agent({ message: 'eta koto taka, dam bolo', prefs: first.prefs });
  assert.equal(price.products[0].id, list.products[0].id);
  const english = await agent({ message: 'Is it in stock?', prefs: first.prefs });
  assert.match(english.reply, /stock/i);
  const none = await agent({ message: 'amar ekta phone lagbe', prefs: first.prefs });
  assert.deepEqual(none.prefs.seen, []);
  assert.match((await agent({ message: 'ei product er dam koto?', prefs: none.prefs })).reply, /কোন পণ্য/);
});

test('one typing mistake still finds the product', async () => {
  assert.deepEqual((await catalog.search({ query: 'suprme' })).products.map(p => p.id), [2]);
});

test('a product named in the message wins over the list on screen', async () => {
  const list = await agent({ message: 'lawn dekhan' });
  const r = await agent({ message: 'suprme er details bolo', prefs: list.prefs });
  assert.equal(r.prefs.focus, 2);
  assert.match(r.reply, /Supreme/);
});

test('clear-chat commands are recognised before any product search', async () => {
  for (const m of ['clear this chat', 'clear chat', 'chat clear koro', 'sob message delete koro', 'নতুন করে শুরু করো', 'চ্যাট পরিষ্কার করো', 'notun kore suru kori', 'Clear Chat!', 'চ্যাট ক্লিয়ার করুন']) {
    const r = await agent({ message: m });
    assert.equal(r.action, 'clear', m);
    assert.ok(!r.links, m);
  }
  for (const m of ['clear glass dekhao', 'how to clear chat history in messenger', 'delete koro na']) assert.equal(nlu.isClearCommand(m), false, m);
});

test('"other product" requests continue the search without repeating products', async () => {
  const first = await agent({ message: 'lawn under 2200' });
  assert.deepEqual(first.products.map(p => p.id), [2]);
  for (const m of ['onno product dhakho', 'aro product dekhao', 'onno ekta dekhao', 'eta chara aro ki ase?', 'আরেকটা দেখাও', 'অন্য পণ্য দেখাও', 'same category theke onno product']) {
    const r = await agent({ message: m, prefs: first.prefs });
    assert.ok(!r.products.some(p => p.id === 2), m);
    assert.ok(!r.links?.length, m);
    assert.equal(r.lang, 'bn', m);
  }
  const fresh = await agent({ message: 'onno product dhakho' });
  assert.match(fresh.reply, /কী ধরনের/);
  const unknown = await agent({ message: 'zzqx bujhao dekhi' });
  assert.ok(!unknown.links?.length);
});

test('availability questions and either Bengali letter form work', async () => {
  const none = await agent({ message: 'iphone 15 ache?' });
  assert.match(none.reply, /Sholok-এ/);
  assert.ok(!none.products.length);
  const unknown = await agent({ message: 'playstation ache?' });
  assert.match(unknown.reply, /playstation/);
  const web = createAgent({ db, catalog, providers: noAI, web: { shoppingLinks: q => [{ title: q, url: 'https://x.test' }], wikipedia: async () => null } });
  for (const form of ['NFC', 'NFD']) {
    const r = await web({ message: 'অন্য ওয়েবসাইটে দেখাও'.normalize(form), prefs: unknown.prefs });
    assert.equal(r.links[0].title, 'playstation', form);
  }
});
