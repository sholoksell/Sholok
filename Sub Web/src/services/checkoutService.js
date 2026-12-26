import api from '../lib/axios';

// Authoritative checkout pricing from the server: verified product prices, stock, weight-based delivery
// charge from Admin Shipping, coupon and bundle discounts.
export const checkoutService = {
  // addressId = a saved address; previewAddress = { division, district, area } while an address is still being typed.
  quote: async ({ items, addressId, previewAddress, couponCode }, signal) => {
    const response = await api.post('/customer-auth/checkout/quote', {
      items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      addressId: addressId || null,
      previewAddress: !addressId && previewAddress ? previewAddress : undefined,
      couponCode: couponCode || null,
    }, { signal });
    return response.data;
  },
};
