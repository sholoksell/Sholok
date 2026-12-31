/** Public facts only, plus delivery charge and verified order status. */
const { computeDeliveryCharge } = require('../deliveryCharge');
const { normalizeDigits, hasTerm } = require('./nlu');

/** Source: the published Help page and the live checkout configuration. */
const FAQ = [
  { key: 'payment', match: /payment|pay\b|cash on delivery|\bcod\b|bkash|nagad|card|পেমেন্ট|বিকাশ|নগদ|ক্যাশ/i,
    en: 'Sholok Shopping checkout currently offers Cash on Delivery: you pay when the parcel arrives.',
    bn: 'Sholok Shopping-এ এখন ক্যাশ অন ডেলিভারি চালু আছে: পার্সেল হাতে পেয়ে টাকা দেবেন।' },
  { key: 'return', match: /return|refund|exchange|রিটার্ন|ফেরত|রিফান্ড|বদল|ferot/i,
    en: 'Damaged or wrong items can be returned or exchanged. Please contact support within 24 hours of delivery (16469 or support@sholok.com).',
    bn: 'নষ্ট বা ভুল পণ্য পেলে রিটার্ন/এক্সচেঞ্জ করা যায়। ডেলিভারির ২৪ ঘণ্টার মধ্যে সাপোর্টে জানান (16469 বা support@sholok.com)।' },
  { key: 'warranty', match: /warranty|guarantee|ওয়ারেন্টি|গ্যারান্টি/i,
    en: 'Sholok has not published a general warranty policy. Please ask about the specific product on 16469 before ordering.',
    bn: 'Sholok-এর কোনো সাধারণ ওয়ারেন্টি নীতি প্রকাশ করা নেই। অর্ডারের আগে 16469-এ কল করে নির্দিষ্ট পণ্যটির কথা জেনে নিন।' },
  { key: 'shipping', match: /how long.{0,20}deliver|delivery time|koto din|kotodin|কত দিন|কতদিন/i,
    en: 'The delivery time is not published for every area. Send your district to see the delivery charge, or call 16469 for the expected date.',
    bn: 'সব এলাকার ডেলিভারি সময় প্রকাশ করা নেই। চার্জ জানতে জেলার নাম লিখুন, আর সম্ভাব্য তারিখ জানতে 16469-এ কল করুন।' },
  { key: 'contact', match: /contact|support|helpline|hotline|customer care|phone number|যোগাযোগ|হেল্পলাইন|সাপোর্ট/i,
    en: 'Call 16469 (8am–10pm every day) or email support@sholok.com.',
    bn: '16469 নম্বরে কল করুন (প্রতিদিন সকাল ৮টা–রাত ১০টা) বা support@sholok.com-এ ইমেইল করুন।' },
  { key: 'order', match: /how (do|to|can).{0,20}order|(kivabe|kibhabe|kemne).{0,20}order|order.{0,20}(kivabe|kibhabe|kemne)|অর্ডার.{0,15}(কীভাবে|কিভাবে)|(কীভাবে|কিভাবে).{0,15}অর্ডার/i,
    en: 'Open a product, add it to the cart, then go to checkout and confirm your delivery address.',
    bn: 'পণ্য খুলে কার্টে যোগ করুন, তারপর চেকআউটে গিয়ে ডেলিভারি ঠিকানা নিশ্চিত করুন।' },
  { key: 'account', match: /account|log ?in|sign ?up|register|password|অ্যাকাউন্ট|লগইন|পাসওয়ার্ড/i,
    en: 'You can chat with me without any account. For your orders and addresses, use the account page at shopping.sholok.com.',
    bn: 'আমার সাথে চ্যাট করতে কোনো অ্যাকাউন্ট লাগে না। অর্ডার ও ঠিকানার জন্য shopping.sholok.com-এর অ্যাকাউন্ট পেজ ব্যবহার করুন।' },
  { key: 'jobs', match: /\bjobs?\b|career|vacancy|চাকরি|chakri/i, en: 'Job listings are on the Sholok Job Portal: https://sholok.com/job-portal/', bn: 'চাকরির বিজ্ঞপ্তি দেখুন Sholok Job Portal-এ: https://sholok.com/job-portal/' },
  { key: 'news', match: /\bnews\b|খবর|সংবাদ|khobor/i, en: 'Latest news is on Sholok News: https://sholok.com/news/', bn: 'সর্বশেষ খবর পাবেন Sholok News-এ: https://sholok.com/news/' },
  { key: 'blog', match: /\bblogs?\b|ব্লগ/i, en: 'Read articles on the Sholok Blog: https://blog.sholok.com/', bn: 'লেখা পড়ুন Sholok Blog-এ: https://blog.sholok.com/' },
];

const faqAnswer = (text, lang) => {
  const hit = FAQ.find(f => f.match.test(text));
  return hit ? { key: hit.key, answer: lang === 'bn' ? hit.bn : hit.en } : null;
};

const BN_DISTRICTS = {
  ঢাকা: 'Dhaka', চট্টগ্রাম: 'Chattogram', রাজশাহী: 'Rajshahi', খুলনা: 'Khulna', সিলেট: 'Sylhet', বরিশাল: 'Barishal', রংপুর: 'Rangpur', ময়মনসিংহ: 'Mymensingh',
  গাজীপুর: 'Gazipur', নারায়ণগঞ্জ: 'Narayanganj', কুমিল্লা: 'Cumilla', বগুড়া: 'Bogura', যশোর: 'Jashore', কক্সবাজার: "Cox's Bazar", ফরিদপুর: 'Faridpur', টাঙ্গাইল: 'Tangail',
};
const ALIASES = { chittagong: 'chattogram', comilla: 'cumilla', bogra: 'bogura', jessore: 'jashore', barisal: 'barishal' };

const isDeliveryQuestion = text => /deliver|shipping|courier|ডেলিভারি|ডেলিভারী|শিপিং/i.test(text);

/** Charge from the same rate tables checkout uses; asks for the district when it is missing. */
async function deliveryCharge(db, text) {
  const [places] = await db.query('SELECT DISTINCT division, district FROM delivery_area_assignments WHERE division IS NOT NULL AND district IS NOT NULL');
  let s = String(text).toLowerCase();
  for (const [from, to] of Object.entries(ALIASES)) s = s.replace(from, to);
  for (const [bn, en] of Object.entries(BN_DISTRICTS)) if (s.includes(bn)) s += ` ${en.toLowerCase()} ${ALIASES[en.toLowerCase()] || ''}`;
  const found = places.find(p => {
    const d = p.district.toLowerCase();
    const alias = Object.keys(ALIASES).find(k => ALIASES[k] === d);
    return hasTerm(s, d) || (alias && hasTerm(s, alias));
  });
  if (!found) return { needDistrict: true };
  const kg = normalizeDigits(s).match(/(\d+(?:\.\d+)?)\s*(kg|কেজি)/);
  const quote = await computeDeliveryCharge(db, { division: found.division, district: found.district, weight: kg ? +kg[1] : 1 });
  return { district: found.district, weight: kg ? +kg[1] : 1, charge: quote.matched ? quote.charge : null };
}

const ORDER_NUMBER = /\b(ORD[A-Z0-9-]{4,30}|SH[A-Z]?-?\d{5,20}|[A-Z]{2,5}-\d{4,}[A-Z0-9-]*)\b/i;
const PHONE = /(?:\+?88)?01[3-9]\d{8}/;

const orderRequest = text => {
  const s = normalizeDigits(text).replace(/(\d)[ ](?=\d)/g, '$1');
  const wants = /track|order status|where is my order|my order|অর্ডার.{0,15}(কোথায়|স্ট্যাটাস|ট্র্যাক)|ট্র্যাক|order kothay/i.test(s);
  const phone = (s.match(PHONE) || [])[0];
  const rest = phone ? s.replace(phone, ' ') : s;
  const number = (rest.match(ORDER_NUMBER) || rest.match(/\border\s*(?:no\.?|number|id|#)?\s*:?\s*([A-Z0-9-]{5,40})/i) || [])[1];
  return wants || (number && phone) ? { number: number && /\d/.test(number) ? number : null, phone: phone || null } : null;
};

/** Exact order number AND the phone on that order. Returns status only: no name, address or items. */
async function orderStatus(db, { number, phone }) {
  const [rows] = await db.query(
    `SELECT order_number, status, created_at, estimated_delivery_date FROM orders
     WHERE order_number = ? AND (RIGHT(REPLACE(COALESCE(shipping_phone,''),' ',''),10) = ? OR RIGHT(REPLACE(COALESCE(delivery_phone,''),' ',''),10) = ?) LIMIT 1`,
    [number, phone.slice(-10), phone.slice(-10)]);
  return rows[0] || null;
}

/** Keep contact details out of third-party AI requests. */
const redact = text => String(text).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/(?:\+?88)?0?1[3-9](?:[ -]?\d){8}/g, '[phone]');

module.exports = { FAQ, faqAnswer, isDeliveryQuestion, deliveryCharge, orderRequest, orderStatus, redact };
