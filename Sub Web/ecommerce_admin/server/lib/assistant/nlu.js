/** Deterministic language understanding: no AI quota needed for budgets, keywords and maths. */

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const normalizeDigits = s => String(s)
  .replace(/[০-৯]/g, d => BN_DIGITS.indexOf(d))
  .replace(/(\d),(?=\d)/g, '$1');

/** Banglish written in Latin letters is answered in Bangla. Includes common short and loose spellings. */
const BANGLISH = 'ami amar amake amk amr apni apnar tumi tomar lagbe lgbe lagto chai chaii chaichi dekhan dekhao dekhaw dekhi dekhte dekhaben koto kto koy koyta taka takar tk moddhe modde vitore bhitore niche upore bhalo bhlo valo vlo kichu kisu ache ase asey ace nai nei naki kothay kothai kivabe kibhabe kemne kmne kemon kmon keno dam daam damer jonno jnno jonne hobe hbe hoy hoyeche den din dao daw dewa diben dibo bolo bolen bolun blen blun koro korun korbo korte korbe korechi kore krbo krte pabo paba pawa paoa jabe jbe jay kinbo kinte kena eta eita etar etir oita ota otar ei oi konta konti kon kar kobe kokhon ekta akta ektu sosta shosta kom beshi besi ferot somporke shomporke bistarito bistarit janao janan jante janben pathao pathaben shathe sathe theke porjonto arekta onno onnano gulo gula ta ti er r dhakho dhakhao dhekhao dhekho onno aro arro arekta chara notun natun shuru suru muche mucho khuje khujo';
const BANGLISH_WORDS = new Set(BANGLISH.split(' ').filter(w => !['taka', 'tk', 'er', 'r', 'ta', 'ti', 'din', 'den', 'ace', 'kar', 'ase'].includes(w)));
const ENGLISH = /\b(what|who|why|how|when|where|which|is|are|was|do|does|can|could|would|should|the|an|of|for|with|my|me|you|i|show|find|give|tell|please|want|need|under|price|write|translate|compare|recommend|explain)\b/i;

/** `previous` keeps the conversation's language when a message ("lawn", "2?") does not show one. */
function detectLanguage(text, chosen = 'auto', previous = null) {
  if (['bn', 'en', 'hi', 'ar'].includes(chosen)) return chosen;
  if (/\b(in english|reply english|english please)\b|ইংরেজিতে (বলো|বলুন|লিখো)|english e (bolo|bolun)/i.test(text)) return 'en';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  const found = String(text).toLowerCase().match(/[a-z]+/g) || [];
  const banglish = found.filter(w => BANGLISH_WORDS.has(w)).length;
  if (banglish) return 'bn';
  if (ENGLISH.test(text)) return 'en';
  return previous === 'bn' ? 'bn' : 'en';
}

const UNIT = { k: 1e3, thousand: 1e3, hajar: 1e3, hazar: 1e3, হাজার: 1e3, lakh: 1e5, lac: 1e5, লাখ: 1e5, লক্ষ: 1e5 };
const AMOUNT = '(?:৳|tk\\.?|bdt)?\\s*(\\d+(?:\\.\\d+)?)\\s*(k\\b|thousand|hajar|hazar|হাজার|lakh|lac\\b|লাখ|লক্ষ)?\\s*(?:৳|tk\\b|taka|bdt|টাকা[\\u09BE-\\u09CC]*|টাকার|takar)?';
const toAmount = (n, unit) => Number(n) * (unit ? UNIT[unit.toLowerCase()] : 1);

/** Returns { max, min, matched } from English, Bangla or Banglish budget phrases. */
function parseBudget(text) {
  const s = normalizeDigits(text).toLowerCase();
  let m = s.match(new RegExp(`(?:between\\s+)?${AMOUNT}\\s*(?:-|to|and|থেকে|theke)\\s*${AMOUNT}`, 'i'));
  if (m && toAmount(m[3], m[4]) >= 100) {
    const min = toAmount(m[1], m[2] || m[4]), max = toAmount(m[3], m[4]);
    if (min < max) return { min, max, matched: m[0] };
  }
  m = s.match(new RegExp(`(?:under|below|less than|within|upto|up to|max(?:imum)?|budget(?: is| of)?|বাজেট)\\s*:?\\s*${AMOUNT}`, 'i'))
    || s.match(new RegExp(`${AMOUNT}\\s*(?:'?র\\s*)?(?:এর\\s*)?(?:মধ্যে|ভেতরে|ভিতরে|নিচে|কমে|moddhe|modde|vitore|bhitore|niche|er moddhe|budget|বাজেট|or less)`, 'i'));
  if (m && toAmount(m[1], m[2]) >= 50) return { max: toAmount(m[1], m[2]), matched: m[0] };
  m = s.match(new RegExp(`(?:over|above|more than|at least)\\s*${AMOUNT}`, 'i'));
  if (m && toAmount(m[1], m[2]) >= 50) return { min: toAmount(m[1], m[2]), matched: m[0] };
  return {};
}

/** Product nouns. A query naming one of these must match it; otherwise we say we do not have it. */
const NOUNS = {
  phone: ['iphone', 'android phone', 'phone', 'mobile', 'smartphone', 'mobail', 'ফোন', 'মোবাইল', 'স্মার্টফোন'],
  laptop: ['laptop', 'notebook computer', 'ল্যাপটপ'],
  mouse: ['mouse', 'মাউস'],
  keyboard: ['keyboard', 'কিবোর্ড'],
  headphone: ['headphone', 'earphone', 'earbud', 'headset', 'হেডফোন'],
  fridge: ['fridge', 'refrigerator', 'ফ্রিজ'],
  tv: ['tv', 'television', 'টিভি'],
  ac: ['air conditioner', 'এসি'],
  watch: ['watch', 'smartwatch', 'ghori', 'ঘড়ি', 'ঘড়ি'],
  shoe: ['shoe', 'sneaker', 'sandal', 'juta', 'জুতা', 'জুতো'],
  bag: ['bag', 'backpack', 'purse', 'ব্যাগ'],
  dress: ['dress', 'জামা', 'jama', 'ড্রেস', 'পোশাক', 'clothing', 'clothes', 'kapor', 'কাপড়', 'কাপড়', 'outfit'],
  lawn: ['lawn', 'লন'],
  chiffon: ['chiffon', 'শিফন'],
  saree: ['saree', 'sari', 'sharee', 'শাড়ি', 'শাড়ি'],
  panjabi: ['panjabi', 'punjabi', 'পাঞ্জাবি'],
  shirt: ['shirt', 'tshirt', 't-shirt', 'শার্ট'],
  pant: ['pant', 'trouser', 'jeans', 'প্যান্ট'],
  threepiece: ['3pc', '3pcs', 'three piece', 'three-piece', 'salwar', 'kameez', 'থ্রি পিস', 'থ্রিপিস', 'সালোয়ার'],
  fruit: ['fruit', 'fol', 'ফল'],
  vegetable: ['vegetable', 'sobji', 'shobji', 'সবজি'],
  fish: ['fish', 'mach', 'মাছ'],
  meat: ['meat', 'chicken', 'beef', 'মাংস', 'মুরগি'],
  rice: ['rice', 'chal', 'চাল'],
  oil: ['oil', 'তেল'],
  milk: ['milk', 'dudh', 'দুধ'],
  toy: ['toy', 'খেলনা'],
  book: ['book', 'boi', 'বই'],
  cosmetic: ['cosmetic', 'makeup', 'lipstick', 'cream', 'মেকআপ', 'ক্রিম'],
  grocery: ['grocery', 'মুদি'],
};
/** Which catalog words satisfy each noun (checked against name, category path, brand and tags). */
const CATALOG_WORDS = {
  phone: ['phone', 'mobile', 'smartphone'], laptop: ['laptop'], mouse: ['mouse'], keyboard: ['keyboard'],
  headphone: ['headphone', 'earphone', 'earbud', 'headset'], fridge: ['fridge', 'refrigerator'], tv: ['tv', 'television'],
  ac: ['air conditioner'], watch: ['watch', 'smartwatch'], shoe: ['shoe', 'sneaker', 'sandal', 'footwear'], bag: ['bag', 'backpack'],
  dress: ['dress', 'clothing', 'lawn', 'chiffon'], lawn: ['lawn'], chiffon: ['chiffon'], saree: ['saree', 'sari'],
  panjabi: ['panjabi', 'punjabi'], shirt: ['shirt'], pant: ['pant', 'trouser', 'jeans'],
  threepiece: ['3pc', '3pcs', 'three piece', 'salwar', 'kameez', 'unstitched', 'semi-stitched'],
  fruit: ['fruit'], vegetable: ['vegetable'], fish: ['fish'], meat: ['meat', 'chicken', 'beef'], rice: ['rice'], oil: ['oil'],
  milk: ['milk'], toy: ['toy'], book: ['book'], cosmetic: ['cosmetic', 'makeup', 'lipstick', 'cream', 'beauty'], grocery: ['grocery'],
};
const AUDIENCE = {
  women: ['women', 'woman', 'ladies', 'female', 'girls', 'মহিলা', 'মেয়ে', 'নারী', 'meyeder', 'meye'],
  men: ['men', 'man', 'male', 'gents', 'ছেলে', 'পুরুষ', 'chele', 'cheleder'],
  baby: ['baby', 'babies', 'kids', 'kid', 'child', 'children', 'বাচ্চা', 'শিশু', 'baccha', 'bacchar'],
};

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Whole-word match for Latin terms (so "phone" never matches "headphone"), prefix match for Bangla. */
function hasTerm(haystack, term) {
  if (/^[\x20-\x7F]+$/.test(term)) return new RegExp(`(^|[^a-z0-9])${esc(term)}(s|es)?($|[^a-z0-9])`, 'i').test(haystack);
  return new RegExp(`(^|[\\s,.!?।'"()-])${esc(term)}`).test(haystack);
}

const STOPWORDS = new Set(('a an the i me my we you your it is are am be of for to in on at with and or show find need want get give '
  + 'please pls can could would should some any good best nice new buy price cost under below within over above less more than budget taka tk bdt '
  + 'product products item items recommend suggest suggestion looking search compare comparison discount discounts offer offers sale deal deals '
  + 'available availability stock gift student students what which how much many do does have has there this that these those cheap cheapest '
  + 'all more other others another everything also just only sob shob সব আরও explain why tell about who when where '
  + 'ami amar amake apni ekta akta kichu lagbe chai dekhan dekhao dekhaw den din jonno moddhe modde koto dam bhalo valo ache ki hobe takar er theke niche vitore '
  + BANGLISH + ' details detail bolte link stock size color colour warranty review reviews rating similar alternative spec specification feature features ' + 'আমি আমার আমাকে আপনি একটা একটি কিছু লাগবে চাই দেখান দেখাও দিন জন্য মধ্যে কত দাম ভালো আছে কি কী হবে টাকা টাকার এর থেকে নিচে পণ্য প্রোডাক্ট ছাড় অফার বাজেট হাজার লাখ').split(' '));

function analyzeQuery(text) {
  const budget = parseBudget(text);
  let s = normalizeDigits(text).toLowerCase();
  if (budget.matched) s = s.replace(budget.matched, ' ');
  const nouns = Object.keys(NOUNS).filter(k => NOUNS[k].some(t => hasTerm(s, t)));
  const audience = Object.keys(AUDIENCE).filter(k => AUDIENCE[k].some(t => hasTerm(s, t)));
  const known = new Set([...Object.values(NOUNS).flat(), ...Object.values(AUDIENCE).flat()]);
  const words = (s.match(/[\p{L}\p{M}\p{N}-]+/gu) || [])
    .filter(w => w.length > 1 && !/^\d+$/.test(w) && !STOPWORDS.has(w) && !known.has(w) && !known.has(w.replace(/e?s$/, '')));
  return {
    budget: { min: budget.min, max: budget.max },
    nouns, audience, words,
    discountOnly: /discount|offer|sale|deals?\b|ছাড়|ছাড়|অফার/i.test(s),
    cheapest: /cheap|lowest|সস্তা|kom dam|কম দাম/i.test(s),
  };
}

/** Safe arithmetic: tokenised and parsed, never eval'd. */
function evaluate(expr) {
  const tokens = expr.match(/\d+(?:\.\d+)?|[-+*/()%^]/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s+/g, '') || tokens.length > 60) return null;
  let i = 0;
  const peek = () => tokens[i];
  const sum = () => { let v = term(); while (peek() === '+' || peek() === '-') v = tokens[i++] === '+' ? v + term() : v - term(); return v; };
  const term = () => { let v = power(); while (peek() === '*' || peek() === '/') v = tokens[i++] === '*' ? v * power() : v / power(); return v; };
  const power = () => { const v = unary(); return peek() === '^' ? (i++, v ** power()) : v; };
  const unary = () => (peek() === '-' ? (i++, -unary()) : postfix());
  const postfix = () => { let v = atom(); while (peek() === '%') { i++; v /= 100; } return v; };
  const atom = () => {
    if (peek() === '(') { i++; const v = sum(); if (tokens[i++] !== ')') throw new Error('paren'); return v; }
    const t = tokens[i++];
    if (!/^\d/.test(t || '')) throw new Error('number');
    return Number(t);
  };
  try {
    const value = sum();
    return i === tokens.length && Number.isFinite(value) ? value : null;
  } catch { return null; }
}

const fmt = n => Number(n.toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 });

/** Percentages, discounts, VAT and plain sums. Returns { formula, result } or null. */
function calculate(text) {
  const s = normalizeDigits(text).toLowerCase().replace(/৳|tk\.?|taka|টাকা[র]?|bdt|,/g, ' ')
    .replace(/×|\bx\b(?=\s*\d)/g, '*').replace(/÷/g, '/').replace(/শতাংশ|percent/g, '%').replace(/\s+/g, ' ').trim();
  let m = s.match(/(\d+(?:\.\d+)?)\s*%\s*(?:discount|off|ছাড়|ছাড়)\s*(?:on|of|from|এ)?\s*(\d+(?:\.\d+)?)/)
    || null;
  let pct, base;
  if (m) [pct, base] = [+m[1], +m[2]];
  else if ((m = s.match(/(\d+(?:\.\d+)?)\s*(?:এ|এর|er|on)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:discount|off|ছাড়|ছাড়)/))) [base, pct] = [+m[1], +m[2]];
  if (m) return { formula: `${fmt(base)} − (${fmt(base)} × ${fmt(pct)}%) `, result: fmt(base - base * pct / 100), extra: fmt(base * pct / 100), kind: 'discount' };
  m = s.match(/(\d+(?:\.\d+)?)\s*%\s*(vat|ভ্যাট)\s*(?:on|of)?\s*(\d+(?:\.\d+)?)/);
  if (m) return { formula: `${fmt(+m[3])} + (${fmt(+m[3])} × ${fmt(+m[1])}%)`, result: fmt(+m[3] * (1 + +m[1] / 100)), extra: fmt(+m[3] * +m[1] / 100), kind: 'vat' };
  m = s.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of|এর)\s*(\d+(?:\.\d+)?)/) || null;
  if (m) return { formula: `${fmt(+m[2])} × ${fmt(+m[1])} ÷ 100`, result: fmt(+m[2] * +m[1] / 100), kind: 'percent' };
  m = s.match(/(\d+(?:\.\d+)?)\s*(?:এর|er)\s*(\d+(?:\.\d+)?)\s*%/);
  if (m) return { formula: `${fmt(+m[1])} × ${fmt(+m[2])} ÷ 100`, result: fmt(+m[1] * +m[2] / 100), kind: 'percent' };
  const expr = s.replace(/^(what is|what's|calculate|hisab|হিসাব)\s*:?/, '').replace(/(koto|কত|=|\?)+\s*(hoy|হয়|হবে)?\s*\??\s*$/, '').trim();
  if (/^[\d\s.+\-*/()%^]+$/.test(expr) && /\d\s*[+*/^]|\d\s*-\s*\d|%/.test(expr)) {
    const value = evaluate(expr);
    if (value !== null) return { formula: expr, result: fmt(value), kind: 'math' };
  }
  return null;
}

/** "clear this chat", "chat clear koro", "নতুন করে শুরু করো": a command for the chat itself, never a product. */
const CLEAR_CHAT = [
  /^(?:please |pls )?(?:clear|reset|delete|erase|remove)(?: (?:this|the|all|my|entire|whole))*(?: (?:chat|chats|conversation|history|messages?))+(?: please| pls)?$/,
  /^(?:please )?(?:clear|reset)(?: all)?$/,
  /^(?:(?:ei|sob|shob|puro|amar) )*(?:chat|message|messages|msg|history|conversation)(?: (?:gula|gulo|ta|history))? (?:clear|delete|reset|remove|muche|mucho|muchhe)(?: (?:koro|kor|korun|koren|kore|dao|daw|den|din|felo|felun))*$/,
  /^(?:notun|natun|notone) (?:kore|vabe|bhabe) (?:shuru|suru) (?:koro|kori|korun|korbo|korte chai)$/,
  /^(?:start over|new chat|start a new chat|restart chat)$/,
  /^(?:(?:এই|সব|পুরো|আমার) )*(?:চ্যাট|মেসেজ|বার্তা|কথোপকথন|হিস্ট্রি)(?:টা|টি|গুলো|গুলা)? (?:পরিষ্কার|ক্লি.{1,2}ার|ডিলিট|রিসেট|মুছে)(?: (?:করো|করুন|কর|করে|দাও|দিন|ফেলো|ফেলুন))*$/,
  /^(?:(?:সব|পুরো) )?(?:চ্যাট|মেসেজ|বার্তা)(?:গুলো)? (?:মুছো|মুছুন)$/,
  /^নতুন (?:করে|ভাবে) শুরু (?:করো|করুন|করি|করতে চাই)$/,
];

const isClearCommand = text => { const s = text.normalize('NFC').toLowerCase().replace(/[।.!?,]+/g, ' ').replace(/\s+/g, ' ').trim(); return CLEAR_CHAT.some(re => re.test(s)); };

module.exports = { isClearCommand, normalizeDigits, detectLanguage, parseBudget, analyzeQuery, evaluate, calculate, hasTerm, CATALOG_WORDS };
