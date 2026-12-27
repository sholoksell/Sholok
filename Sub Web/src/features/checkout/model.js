// Checkout model — ported from the reference checkout (features/checkout/model.ts).
// Prototype data sources (sample addresses, sample delivery rates, localStorage orders, zod) are gone:
// addresses, delivery charge, prices and orders now come from the SHOLOK backend (see Checkout.jsx / services).
export const OTHER_AREA = 'Other Area';
export const paymentNames = { cod: 'Cash on Delivery', bkash: 'bKash', nagad: 'Nagad', online: 'Card / Online Payment' };
export const money = (value) => `৳ ${Number(value || 0).toLocaleString('en-BD', { maximumFractionDigits: 2 })}`;
export const clampQuantity = (quantity) => Math.min(20, Math.max(1, Math.trunc(quantity) || 1));
// Payment methods offered at checkout. bKash, Nagad and online payment stay wired up; add their ids here to show them again.
export const enabledPayments = ['cod'];

export const blankAddress = { fullName: '', phone: '', division: '', district: '', area: '', otherArea: '', street: '', landmark: '', notes: '', label: 'Home' };

export const validPhone = (phone) => /^(?:\+?880|0)1[3-9]\d{8}$/.test(String(phone || '').replace(/[\s()-]/g, ''));

/** Same rules and messages as the reference addressSchema. `lists` = { divisions, districts, areas } loaded from the API. */
export function validateAddress(address, lists) {
  const errors = {};
  const set = (key, message) => { if (!errors[key]) errors[key] = message; };
  const name = String(address.fullName || '').trim();
  if (!name) set('fullName', 'Please enter your full name.'); else if (name.length > 100) set('fullName', 'Name must be 100 characters or fewer.');
  if (!validPhone(String(address.phone || '').trim())) set('phone', 'Enter a valid Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX).');
  if (!address.division || (lists?.divisions && !lists.divisions.includes(address.division))) set('division', 'Please select your division.');
  if (!address.district || (lists?.districts && !lists.districts.includes(address.district))) set('district', 'Please select a district in your division.');
  if (!address.area || (lists?.areas && address.area !== OTHER_AREA && !lists.areas.includes(address.area))) set('area', address.area ? 'Please select an area / upazila.' : 'Please select your area / upazila.');
  if (String(address.otherArea || '').length > 100) set('otherArea', 'Locality must be 100 characters or fewer.');
  const street = String(address.street || '').trim();
  if (!street) set('street', 'Please enter your house, road or block details.'); else if (street.length > 250) set('street', 'Address must be 250 characters or fewer.');
  if (String(address.landmark || '').length > 150) set('landmark', 'Landmark must be 150 characters or fewer.');
  if (String(address.notes || '').length > 300) set('notes', 'Instructions must be 300 characters or fewer.');
  if (!['Home', 'Office'].includes(address.label)) set('label', 'Choose Home or Office.');
  if (address.area === OTHER_AREA && !String(address.otherArea || '').trim()) set('otherArea', 'Please enter your locality.');
  return errors;
}

export const normalizeAddress = (a) => ({
  fullName: a.fullName || '', phone: a.phone || '', division: a.division || '', district: a.district || '', area: a.area || '',
  otherArea: a.otherArea || '', street: a.street || '', landmark: a.landmark || '', notes: a.notes || '', label: a.label === 'Office' ? 'Office' : 'Home',
});

/** Backend address row -> reference SavedAddress shape. */
export const fromApi = (a) => ({
  id: String(a._id), isDefault: !!a.isDefault, complete: a.complete !== false,
  fullName: a.name || '', phone: a.phone || '', division: a.division || '', district: a.district || a.city || '', area: a.area || '',
  otherArea: a.otherArea || '', street: a.street || '', landmark: a.landmark || '', notes: a.deliveryInstructions || '', label: a.label === 'Office' ? 'Office' : 'Home',
  rawLabel: a.label || '', legacyCity: a.city || '', legacyLine: !a.division ? [a.street, a.state, a.city, a.zipCode].filter(Boolean).join(', ') : '',
});

/** Reference Address -> backend payload (saved address or inline order address). */
export const toApi = (a, extra = {}) => ({
  label: a.label, name: a.fullName.trim(), phone: a.phone.trim(), division: a.division, district: a.district, area: a.area,
  otherArea: a.area === OTHER_AREA ? a.otherArea.trim() : '', street: a.street.trim(), landmark: a.landmark.trim(), deliveryInstructions: a.notes.trim(), ...extra,
});

export function addressLines(address) {
  if (address.legacyLine) return address.legacyLine;
  const area = address.area === OTHER_AREA ? address.otherArea : address.area;
  return [address.street, area, address.district, address.division].filter(Boolean).join(', ');
}

export const paymentInstruction = (payment) => {
  if (payment === 'bkash') return 'Your bKash payment instructions will be shown after order placement.';
  if (payment === 'nagad') return 'Your Nagad payment instructions will be shown after order placement.';
  if (payment === 'online') return 'Your card payment instructions will be shown after order placement.';
  return 'Pay the delivery rider when your order arrives.';
};

const fmtDay = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export function estimateText(days) {
  const d = Number(days) > 0 ? Number(days) : 3;
  return `Estimated delivery: ${fmtDay(new Date(Date.now() + d * 86400000))} – ${fmtDay(new Date(Date.now() + (d + 2) * 86400000))}`;
}

/** An older address (saved before divisions/areas existed) -> a prefilled draft the customer only has to complete. */
export function legacyDraft(item, customer) {
  const parts = String(item.rawLabel || '').split(',').map((s) => s.trim()).filter(Boolean);
  const loc = parts.length === 3 ? { area: parts[0], district: parts[1], division: parts[2] } : {};
  return normalizeAddress({ ...blankAddress, fullName: item.fullName || customer?.name || '', phone: item.phone || customer?.phone || '', ...loc, street: '', label: 'Home' });
}
