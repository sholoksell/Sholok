import api from '../lib/axios';

// Customer address book — one backend table (customer_addresses) shared by Account and Checkout.
// Every call returns the customer's full, up-to-date address list.
export const addressService = {
  getAll: async () => {
    const response = await api.get('/customer-auth/addresses');
    return response.data;
  },

  create: async (addressData) => {
    const response = await api.post('/customer-auth/addresses', addressData);
    return response.data;
  },

  // Same as create, but also tells which address was just created (so Checkout can select it).
  createAndSelect: async (addressData) => {
    const response = await api.post('/customer-auth/addresses', addressData);
    const createdId = Number(response.headers?.['x-created-id']) || null;
    return { list: response.data, createdId };
  },

  update: async (id, addressData) => {
    const response = await api.put(`/customer-auth/addresses/${id}`, addressData);
    return response.data;
  },

  delete: async (id) => {
    const response = await api.delete(`/customer-auth/addresses/${id}`);
    return response.data;
  },

  setDefault: async (id) => {
    const response = await api.patch(`/customer-auth/addresses/${id}/set-default`);
    return response.data;
  },
};
