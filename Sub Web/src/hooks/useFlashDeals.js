import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/axios';

/** Running flash sale products. Re-read every 30s and on return to the tab so admin changes show up. */
export function useFlashDeals() {
  const [deals, setDeals] = useState([]);
  const load = useCallback(() => {
    api.get('/marketing/flash-sale-products/active')
      .then((res) => setDeals(res.data?.products || []))
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    window.addEventListener('focus', load);
    return () => { clearInterval(id); window.removeEventListener('focus', load); };
  }, [load]);

  const live = deals.filter((d) => new Date(d.flash_end).getTime() > Date.now());
  return {
    products: live.map((d) => ({
      _id: d.product_id, name: d.name, nameBn: d.nameBn, slug: d.slug, thumbnail: d.thumbnail, stock: d.stock,
      regularPrice: d.regular_price, comparePrice: d.regular_price, price: d.flash_price, salePrice: d.flash_price,
    })),
    title: [...new Set(live.map((d) => d.flash_sale_title))].join(' · '),
    endsAt: live[0]?.flash_end, // the API lists the soonest-ending sale first
    reload: load,
  };
}
