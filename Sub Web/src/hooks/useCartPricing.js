import { useEffect, useState } from 'react';
import api from '@/lib/axios';

/** Current server price of the cart (flash sales and discounts). Falls back to null: show stored prices. */
export function useCartPricing(items) {
  const [pricing, setPricing] = useState(null);
  const lines = items.map((i) => ({ productId: i.productId || i._id, quantity: i.quantity || 1 }));
  const key = JSON.stringify(lines);
  useEffect(() => {
    let live = true;
    if (!lines.length) { setPricing(null); return undefined; }
    const timer = setTimeout(() => {
      api.post('/pricing/cart', { items: lines })
        .then((r) => { if (live) setPricing({ ...r.data, key }); })
        .catch(() => { if (live) setPricing(null); });
    }, 200);
    return () => { live = false; clearTimeout(timer); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = {};
  (pricing?.items || []).forEach((i) => { byId[i.productId] = i; });
  // totals are only trusted while they describe exactly what is in the cart now
  const complete = pricing?.key === key && lines.every((l) => byId[l.productId]);
  return { byId, totals: complete ? pricing : null };
}

export const discountLabel = (d) => `${d.name} (${d.type === 'percentage' ? `${d.value}%` : `৳${d.value}`} off · ${d.source})`;
