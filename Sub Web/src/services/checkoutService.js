import api from '../lib/axios';

// Authoritative checkout pricing from the server: verified product prices, stock, weight-based delivery
// charge from Admin Shipping, coupon and bundle discounts.
export const checkoutService = {
  quote: async ({ items, addressId, couponCode }, signal) => {
    const response = await api.post('/customer-auth/checkout/quote', {
      items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      addressId: addressId || null,
      couponCode: couponCode || null,
    }, { signal });
    return response.data;
  },
};
