import { OTHER_AREA } from './locations';

export const blankAddress = { label: 'Home', name: '', phone: '', division: '', district: '', area: '', otherArea: '', street: '', landmark: '', deliveryInstructions: '', isDefault: false };

export const validBdPhone = (p) => /^(?:\+?880|0)1[3-9]\d{8}$/.test(String(p || '').replace(/[\s()-]/g, ''));

export function validateAddress(v) {
  const e = {};
  if (!String(v.name || '').trim()) e.name = 'Please enter your full name.';
  else if (v.name.trim().length > 100) e.name = 'Name must be 100 characters or fewer.';
  if (!validBdPhone(v.phone)) e.phone = 'Enter a valid Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX).';
  if (!v.division) e.division = 'Please select your division.';
  if (!v.district) e.district = 'Please select a district.';
  if (!v.area) e.area = 'Please select your area / upazila.';
  if (v.area === OTHER_AREA && !String(v.otherArea || '').trim()) e.otherArea = 'Please enter your locality.';
  if (!String(v.street || '').trim()) e.street = 'Please enter house, road or block details.';
  else if (v.street.trim().length > 250) e.street = 'Address must be 250 characters or fewer.';
  if (String(v.landmark || '').length > 150) e.landmark = 'Landmark must be 150 characters or fewer.';
  if (String(v.deliveryInstructions || '').length > 300) e.deliveryInstructions = 'Instructions must be 300 characters or fewer.';
  return e;
}

/** One-line human readable address */
export function addressLine(a) {
  if (!a) return '';
  if (!a.division && !a.area) {          // legacy free-text address
    return [a.street, a.state, a.city, a.zipCode].filter(Boolean).join(', ');
  }
  const area = a.area === OTHER_AREA ? a.otherArea : a.area;
  return [a.street, area, a.district || a.city, a.division].filter(Boolean).join(', ');
}

export function toFormValues(a) {
  if (!a) return { ...blankAddress };
  return {
    label: a.label === 'Office' ? 'Office' : 'Home', name: a.name || '', phone: a.phone || '',
    division: a.division || '', district: a.division ? (a.district || a.city || '') : '', area: a.area || '', otherArea: a.otherArea || '',
    street: a.division ? (a.street || '') : (a.street || ''), landmark: a.landmark || '', deliveryInstructions: a.deliveryInstructions || '',
    isDefault: !!a.isDefault,
  };
}

export const toPayload = (v) => ({
  label: v.label, name: v.name.trim(), phone: v.phone.trim(), division: v.division, district: v.district, area: v.area,
  otherArea: v.area === OTHER_AREA ? v.otherArea.trim() : '', street: v.street.trim(), landmark: v.landmark.trim(),
  deliveryInstructions: v.deliveryInstructions.trim(), isDefault: !!v.isDefault,
});
