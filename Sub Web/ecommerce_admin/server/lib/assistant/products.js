/** Questions about products already on screen, answered only from the product records. */
const { normalizeDigits, analyzeQuery } = require('./nlu');

const say = (lang, en, bn) => (lang === 'bn' ? bn : en);
const money = n => `৳${Number(n).toLocaleString('en-US')}`;

const INTENTS = [
  ['quality', /(\b(eta|eita|etar|ei|it|this)\b|এটা|এটি|এটার).*(\b(valo|vlo|bhalo|kemon|kmn|good|quality)\b|ভালো|কেমন|মান)|quality (kemon|kmn)|মান কেমন|^(kemon|কেমন)\s*\??$/i],
  ['compare', /compare|তুলনা|tulona|পার্থক্য|parthokko|difference/i],
  ['similar', /similar|alternative|like this|cheaper|best value|একই রকম|এরকম|এই ধরনের|erokom|ek ?rokom|বিকল্প|কম দামে|kom dame|সেরা|\bsera\b/i],
  ['warranty', /warranty|guarantee|ওয়ারেন্টি|গ্যারান্টি/i],
  ['reviews', /review|rating|রিভিউ|রেটিং|মতামত/i],
  ['variants', /size|colou?r|variant|সাইজ|মাপ|রং(?!পুর)|রঙ/i],
  ['stock', /stock|available|availability|স্টক|পাওয়া যাবে|pawa jabe|paoa jabe|ache ki|আছে কি|আছে\?|ache\?/i],
  ['link', /\blink\b|লিংক|product page|buy (this|it|now)|purchase|order (this|it)|কিনতে চাই|কিনব|kinbo|kinte chai/i],
  ['price', /price|\bcost\b|discount|দাম|মূল্য|\bdam\b|\bdaam\b|koto taka|কত টাকা|ছাড়/i],
  ['details', /details?|describe|feature|spec(ification)?s?\b|material|fabric|weight|বিস্তারিত|bistari?to|biboron|বিবরণ|সম্পর্কে|somporke|shomporke|বৈশিষ্ট্য|কাপড়টা|fabric|ওজন|tell me (more )?about/i],
];
const REFERS = /\b(this|it|that|these|those|eta|eita|etar|etir|oita|ota|otar|ei|oi)\b|এই|এটা|এটি|এটার|এটির|ওটা|ওটার|সেটা|সেটার/i;
const ORDINALS = [
  [/\b(1st|first|prothom)\b|প্রথম|\b1\s*(no\b|number|num|nombor)|1\s*নম্বর|১ নং|1\s*নং/i, 0],
  [/\b(2nd|second|ditiyo|dwitiyo)\b|দ্বিতীয়|\b2\s*(no\b|number|num|nombor)|2\s*নম্বর|2\s*নং/i, 1],
  [/\b(3rd|third|tritiyo)\b|তৃতীয়|\b3\s*(no\b|number|num|nombor)|3\s*নম্বর|3\s*নং/i, 2],
  [/\b(4th|fourth|choturtho)\b|চতুর্থ|\b4\s*(no\b|number|num|nombor)|4\s*নম্বর|4\s*নং/i, 3],
  [/\b(5th|fifth)\b|পঞ্চম|5\s*নম্বর|\b5\s*(no\b|number)/i, 4],
  [/\b(6th|sixth)\b|ষষ্ঠ|6\s*নম্বর|\b6\s*(no\b|number)/i, 5],
  [/\b(last|shesh)\b|শেষের/i, -1],
];

const intentOf = text => (INTENTS.find(([, re]) => re.test(text)) || [])[0] || null;
const ordinalsOf = text => ORDINALS.filter(([re]) => re.test(normalizeDigits(text))).map(([, i]) => i);
const nameWords = name => (String(name).toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => !['lawn', 'digital', 'printed', 'collection', 'embroidered'].includes(w));

/** Which of the products on screen the message means; null when it could be any of several. */
function pick(message, products, focus) {
  const chosen = ordinalsOf(message).map(i => products.at(i)).filter(Boolean);
  if (chosen.length) return chosen[0];
  const text = message.toLowerCase();
  const scored = products.map(p => ({ p, n: nameWords(p.name).filter(w => text.includes(w)).length })).sort((a, b) => b.n - a.n);
  if (scored[0]?.n && scored[0].n > (scored[1]?.n || 0)) return scored[0].p;
  return products.find(p => p.id === focus) || (products.length === 1 ? products[0] : null);
}

const chips = (lang, kind) => (kind === 'list'
  ? say(lang, ['Details of the 1st', 'Compare them', 'Show more products'], ['১ নম্বরটার বিস্তারিত', 'এগুলো তুলনা করো', 'আরও পণ্য দেখাও'])
  : say(lang, ['What is the price?', 'Is it in stock?', 'Similar products', 'Show on other websites'], ['দাম কত?', 'স্টকে আছে?', 'একই রকম পণ্য দেখাও', 'অন্য ওয়েবসাইটে দেখাও']));

const priceLine = (lang, p) => (p.discountPercent
  ? say(lang, `${money(p.price)} (regular ${money(p.regularPrice)}, ${p.discountPercent}% off)`, `${money(p.price)} (আগের দাম ${money(p.regularPrice)}, ${p.discountPercent}% ছাড়)`)
  : say(lang, `${money(p.price)} (no discount now)`, `${money(p.price)} (এখন কোনো ছাড় নেই)`));
const stockLine = (lang, p) => (p.inStock ? say(lang, `In stock (${p.stock} available)`, `স্টকে আছে (${p.stock}টি)`) : say(lang, 'Out of stock', 'স্টক নেই'));
const variantLine = v => [v.name, v.price ? money(v.price) : '', v.stock != null ? `(${v.stock})` : ''].filter(Boolean).join(' ');

function details(lang, p) {
  const bn = lang === 'bn';
  const lines = (bn && p.detailsBn.length ? p.detailsBn : p.details);
  const category = p.categoryNames.at(-1) && (bn ? p.categoryNames.at(-1).bn || p.categoryNames.at(-1).name : p.categoryNames.at(-1).name);
  const title = bn && p.nameBn ? `${p.name} (${p.nameBn})` : p.name;
  const missing = [
    !p.variants.length && say(lang, 'sizes and colours', 'সাইজ ও রং'),
    say(lang, 'warranty', 'ওয়ারেন্টি'),
    !p.reviewCount && say(lang, 'customer reviews', 'ক্রেতার রিভিউ'),
    say(lang, 'suggested uses or care instructions', 'ব্যবহার বা যত্নের নির্দেশনা'),
  ].filter(Boolean).join(', ');
  return [
    `## ${title}`,
    category ? say(lang, `A product in Sholok's ${category} collection.`, `Sholok-এর ${category} ক্যাটাগরির একটি পণ্য।`) : '',
    `## ${say(lang, 'Features', 'বৈশিষ্ট্য')}`,
    ...(lines.length ? lines.map(l => `• ${l}`) : [say(lang, '• No description has been added for this product.', '• এই পণ্যের কোনো বিবরণ দেওয়া হয়নি।')]),
    p.weightKg ? `• ${say(lang, 'Weight', 'ওজন')}: ${p.weightKg} kg` : '',
    ...(p.variants.length ? [`## ${say(lang, 'Options', 'ভ্যারিয়েন্ট')}`, ...p.variants.map(v => `• ${variantLine(v)}`)] : []),
    `## ${say(lang, 'Price and stock', 'দাম ও স্টক')}`,
    `• ${priceLine(lang, p)}`,
    `• ${stockLine(lang, p)}`,
    `## ${say(lang, 'Not in the product record', 'যে তথ্য দেওয়া নেই')}`,
    `• ${missing}`,
    `${say(lang, 'Product page', 'পণ্যের পেজ')}: ${p.url}`,
  ].filter(Boolean).join('\n');
}

function answer(intent, lang, p) {
  const name = p.name;
  if (intent === 'price') return `${name}\n• ${say(lang, 'Price', 'দাম')}: ${priceLine(lang, p)}\n• ${stockLine(lang, p)}`;
  if (intent === 'stock') return `${name}: ${stockLine(lang, p)}।`.replace(/।$/, say(lang, '.', '।'));
  if (intent === 'link') return `${say(lang, `Open the product page to see and buy ${name}:`, `${name} দেখতে ও কিনতে পণ্যের পেজ খুলুন:`)}\n${p.url}\n${say(lang, 'Add it to the cart there. I cannot add to the cart or place orders from this chat.', 'সেখানে কার্টে যোগ করুন। এই চ্যাট থেকে কার্টে যোগ বা অর্ডার করা যায় না।')}`;
  if (intent === 'variants') {
    return p.variants.length ? `${name}\n${p.variants.map(v => `• ${variantLine(v)}`).join('\n')}`
      : say(lang, `No size or colour options are recorded for ${name}. Please check the product page or call 16469.`, `${name}-এর কোনো সাইজ বা রঙের অপশন রেকর্ডে নেই। পণ্যের পেজ দেখুন বা 16469-এ কল করুন।`);
  }
  if (intent === 'warranty') return say(lang, `No warranty information is recorded for ${name}. Please call 16469 before ordering. Damaged or wrong items can be reported within 24 hours of delivery.`, `${name}-এর ওয়ারেন্টির কোনো তথ্য দেওয়া নেই। অর্ডারের আগে 16469-এ কল করুন। নষ্ট বা ভুল পণ্য পেলে ডেলিভারির ২৪ ঘণ্টার মধ্যে জানান।`);
  if (intent === 'reviews') {
    return p.reviewCount
      ? `${name}: ${p.rating} / 5 (${p.reviewCount})\n${p.reviews.map(r => `• ${r}`).join('\n')}`.trim()
      : say(lang, `${name} has no customer reviews yet, so I cannot say how buyers found it.`, `${name}-এর এখনো কোনো ক্রেতার রিভিউ নেই, তাই ক্রেতারা কেমন পেয়েছেন বলতে পারছি না।`);
  }
  if (intent === 'quality') {
    const lines = (lang === 'bn' && p.detailsBn.length ? p.detailsBn : p.details).map(l => `• ${l}`);
    const reviews = p.reviewCount ? say(lang, `Buyers rate it ${p.rating} / 5 (${p.reviewCount}).`, `ক্রেতাদের রেটিং ${p.rating} / 5 (${p.reviewCount})।`)
      : say(lang, 'There are no customer reviews yet, so I cannot say how good it is.', 'এখনো কোনো ক্রেতার রিভিউ নেই, তাই মান কেমন তা নিশ্চিত করে বলতে পারছি না।');
    return [name, reviews, lines.length ? say(lang, 'What the product record says:', 'পণ্যের বিবরণে যা আছে:') : '', ...lines, priceLine(lang, p)].filter(Boolean).join('\n');
  }
  return details(lang, p);
}

/**
 * Returns a reply when the message is about products the customer has seen, otherwise null.
 * @param catalog needs details(), full(), similar() and compare()
 */
async function productTurn({ message, lang, catalog, contextIds = [], focus, budget, hasPhoto = false }) {
  const intent = intentOf(message);
  if (!intent) return null;
  const a = analyzeQuery(message);
  const refers = REFERS.test(message) || ordinalsOf(message).length > 0;
  const onScreen = [];
  for (let i = 0; i < contextIds.length && i < 8; i += 4) onScreen.push(...await catalog.details(contextIds.slice(i, i + 4)));
  const focused = focus && !onScreen.some(p => p.id === focus) ? await catalog.details([focus]) : [];
  const known = [...onScreen, ...focused];
  // A new search ("lawn dress price", "phone under 20000") is not a question about what is on screen.
  const newSearch = !refers && (a.nouns.length > 0 || a.budget.max || a.budget.min || (a.discountOnly && /show|find|products?|পণ্য|দেখা|dekha/i.test(message)));

  /** Puts the one product the message names into `known`, or returns a list to choose from. */
  async function lookUp() {
    const found = await catalog.search({ query: message, maxPrice: budget.max, minPrice: budget.min });
    if (found.total > 1) {
      return { reply: say(lang, 'I found these. Send the number of the one you mean.', 'এগুলো পেলাম। কোনটির কথা বলছেন, নম্বর লিখুন।'), products: found.products, suggestions: chips(lang, 'list') };
    }
    if (found.total === 1) { known.splice(0, known.length, found.products[0]); focus = found.products[0].id; }
    return null;
  }

  if (!known.length) {
    // "this one's price" with nothing on screen: ask, rather than guess.
    if (!hasPhoto && !a.nouns.length && !a.words.length && ['details', 'price', 'stock', 'link', 'variants'].includes(intent)) {
      return { reply: say(lang, 'Which product do you mean? Type its name, or search first and then ask.', 'কোন পণ্যের কথা বলছেন? নাম লিখুন, অথবা আগে পণ্য খুঁজে তারপর জিজ্ঞেস করুন।') };
    }
    if (intent !== 'details' || !a.words.length) return null;
    const named = await lookUp();
    if (named) return named;
    if (!known.length) return null;
  } else if (newSearch) return null;
  else if (!refers && a.words.length && intent !== 'compare' && intent !== 'similar'
    && !known.some(p => nameWords(p.name).some(w => message.toLowerCase().includes(w)))) {
    // The message names something that is not on screen: look it up instead of asking about the old list.
    const named = await lookUp();
    if (named) return named;
  }

  if (intent === 'compare') {
    const chosen = ordinalsOf(message).map(i => onScreen.at(i)).filter(Boolean);
    const list = (chosen.length >= 2 ? chosen : onScreen).slice(0, 4);
    if (list.length < 2) return { reply: say(lang, 'I need at least two products to compare. Search for a few first.', 'তুলনা করতে অন্তত দুটি পণ্য লাগবে। আগে কয়েকটি পণ্য খুঁজুন।') };
    const r = await catalog.compare(list.map(p => p.id));
    return { reply: say(lang, 'Here is the comparison. Anything not recorded shows as "Not available".', 'তুলনা নিচে দিলাম। যে তথ্য নেই তা "Not available" দেখাচ্ছে।'), products: r.products, comparison: r.rows };
  }

  const target = pick(message, known, focus);
  if (!target) {
    return {
      reply: `${say(lang, 'Which one do you mean? Send its number.', 'কোনটির কথা বলছেন? নম্বর লিখুন।')}\n${onScreen.map((p, i) => `${i + 1}. ${p.name} — ${money(p.price)}`).join('\n')}`,
      products: onScreen,
      suggestions: onScreen.slice(0, 4).map((_, i) => say(lang, `Details of number ${i + 1}`, `${i + 1} নম্বরটার বিস্তারিত`)),
    };
  }

  if (intent === 'similar') {
    const cheaper = /cheaper|কম দামে|kom dame/i.test(message);
    const others = await catalog.similar(target.id, { cheaper });
    if (!others.length) {
      return { reply: cheaper ? say(lang, `Sholok has nothing cheaper than ${target.name} in the same category right now.`, `একই ক্যাটাগরিতে ${target.name}-এর চেয়ে কম দামের কিছু এখন Sholok-এ নেই।`)
        : say(lang, 'There is no other product in this category right now.', 'এই ক্যাটাগরিতে এখন আর কোনো পণ্য নেই।'), products: [target], focus: target.id };
    }
    return {
      reply: say(lang, `${cheaper ? 'Cheaper' : 'Similar'} products in stock, lowest price first (ranked by price only; there are no reviews to judge quality).`,
        `${cheaper ? 'কম দামের' : 'একই রকম'} স্টকে থাকা পণ্য, কম দাম আগে (শুধু দাম দিয়ে সাজানো; মান বিচারের মতো রিভিউ নেই)।`),
      products: others, seen: [target.id, ...others.map(p => p.id)], suggestions: chips(lang, 'list'),
    };
  }

  const full = await catalog.full(target.id);
  if (!full) return null;
  return { reply: answer(intent, lang, full), products: [target], focus: target.id, suggestions: chips(lang, 'one'), facts: details('en', full) };
}

module.exports = { productTurn, intentOf, pick, chips, details };
