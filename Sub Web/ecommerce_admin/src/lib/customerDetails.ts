// One customer-details format for every Orders screen (order page, orders list,
// invoice, print, shipment info). Mirrors server/lib/customerDetails.js.
//
//   Customer Details
//   Hasina Begum
//   Address: House 47
//   Area: Agargaon, City / District: Dhaka,
//   Division: Dhaka.
//   Landmark: <only when provided>
//   Phone: 01533412566
//
// Optional parts are omitted – never rendered blank, "undefined" or "null".

export interface AddressLike {
  name?: string | null;
  phone?: string | null;
  street?: string | null;
  area?: string | null;
  city?: string | null;
  division?: string | null;
  state?: string | null;
  landmark?: string | null;
  deliveryInstructions?: string | null;
}

export interface DetailLine {
  key: 'name' | 'address' | 'location' | 'division' | 'landmark' | 'phone';
  text: string;
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());

export function customerDetailsLines(a: AddressLike | null | undefined, fallbackName = ''): DetailLine[] {
  const addr = a || {};
  const area = s(addr.area), city = s(addr.city), division = s(addr.division || addr.state), street = s(addr.street);
  const loc = [area && `Area: ${area}`, city && `City / District: ${city}`].filter(Boolean) as string[];
  const lines: DetailLine[] = [{ key: 'name', text: s(addr.name) || s(fallbackName) }];
  if (street) lines.push({ key: 'address', text: `Address: ${street}` });
  if (loc.length) lines.push({ key: 'location', text: loc.join(', ') + (division ? ',' : '.') });
  if (division) lines.push({ key: 'division', text: `Division: ${division}.` });
  if (s(addr.landmark)) lines.push({ key: 'landmark', text: `Landmark: ${s(addr.landmark)}` });
  if (s(addr.phone)) lines.push({ key: 'phone', text: `Phone: ${s(addr.phone)}` });
  return lines.filter(l => l.text);
}

export const customerDetailsText = (a: AddressLike | null | undefined, fallbackName = '') =>
  customerDetailsLines(a, fallbackName).map(l => l.text).join('\n');

export const escapeHtml = (v: unknown) =>
  String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const customerDetailsHtml = (a: AddressLike | null | undefined, fallbackName = '') =>
  customerDetailsLines(a, fallbackName)
    .map((l, i) => `<p>${i === 0 ? `<strong>${escapeHtml(l.text)}</strong>` : escapeHtml(l.text)}</p>`).join('');

export const deliveryInstructionsOf = (a: AddressLike | null | undefined, order?: { deliveryInstructions?: string | null }) =>
  s(a?.deliveryInstructions) || s(order?.deliveryInstructions);
