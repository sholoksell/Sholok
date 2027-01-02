// One consolidated discount line for checkout, order details and the confirmation window.
// Every name, percentage and amount comes from the server; nothing here calculates a price.

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const off = (type, value) => (type === 'percentage' ? `${Number(value)}% off` : `৳${Number(value).toLocaleString('en-BD')} off`);
export const offerLabel = (d) => `${d.name} (${off(d.type, d.value)})`;

/** quote = POST /customer-auth/checkout/quote. Returns { amount, labels }. */
export function quoteDiscount(quote) {
  if (!quote) return { amount: 0, labels: [] };
  const labels = new Set();
  (quote.items || []).forEach((item) => {
    (item.discounts || []).forEach((d) => labels.add(offerLabel(d)));
    if (item.flashSale && item.discountAmount > 0) labels.add(item.flashSale);
  });
  (quote.bundles || []).forEach((b) => { if (b.discount > 0) labels.add(b.name); });
  const c = quote.coupon;
  if (c && quote.couponDiscount > 0) labels.add(c.discountType ? `Promo ${c.code} (${off(c.discountType, c.discountValue)})` : `Promo ${c.code}`);
  return { amount: round2((quote.itemDiscount || 0) + (quote.discount || 0)), labels: [...labels] };
}
