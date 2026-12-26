// Location lists come from the same tables Admin Shipping uses, so every selectable
// division / district / area can actually be priced (or reported as unavailable) by the shipping rates.
export const OTHER_AREA = 'Other Area';
const cache = new Map();

function load(url) {
  if (!cache.has(url)) {
    const p = fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((d) => (Array.isArray(d) ? d.map((x) => x.name).filter(Boolean) : []))
      .catch(() => { cache.delete(url); return null; });
    cache.set(url, p);
  }
  return cache.get(url);
}

export const getDivisions = () => load('/api/delivery-coverage/location/divisions');
export const getDistricts = (division) => (division ? load(`/api/delivery-coverage/location/districts?division=${encodeURIComponent(division)}`) : Promise.resolve([]));
export const getAreas = (district) => (district ? load(`/api/delivery-coverage/location/areas?district=${encodeURIComponent(district)}`) : Promise.resolve([]));
