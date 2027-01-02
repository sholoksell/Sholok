// Category page filtering. Every option comes from the products actually loaded: a filter
// with nothing to choose from is not shown.

export const priceOf = (p) => Number(p.salePrice ?? p.price ?? p.regularPrice ?? 0) || 0;

export const percentOff = (p) => {
  const regular = Number(p.comparePrice ?? p.regularPrice) || 0;
  const price = priceOf(p);
  return regular > price ? Math.round(((regular - price) / regular) * 100) : 0;
};

const list = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
const text = (v) => String((v && typeof v === 'object' ? v.name ?? v.value : v) ?? '').trim();

/** { label: [values] } for one product: subcategory, brand, attributes, variants, offers. */
function traits(p) {
  const out = new Map();
  const add = (label, value) => {
    const v = text(value);
    if (!label || !v) return;
    if (!out.has(label)) out.set(label, new Set());
    out.get(label).add(v);
  };
  const title = (k) => { const s = String(k).trim(); return /^colou?r$/i.test(s) ? 'Color' : s.charAt(0).toUpperCase() + s.slice(1); };
  add('Collection', p.categoryId?.name ?? p.categoryName);
  add('Brand', p.brand?.name ?? p.brandName ?? (typeof p.brand === 'string' ? p.brand : ''));
  list(p.sizes).forEach((v) => add('Size', v));
  list(p.colors).forEach((v) => add('Color', v));
  const attributes = Array.isArray(p.attributes)
    ? p.attributes.map((a) => [a?.name, a?.value ?? a?.values])
    : Object.entries(p.attributes || {});
  attributes.forEach(([k, v]) => { if (k) list(v).forEach((x) => add(title(k), x)); });
  list(p.variants).forEach((variant) => Object.entries(variant?.attributes || {}).forEach(([k, v]) => list(v).forEach((x) => add(title(k), x))));
  list(p.availableDiscounts).forEach((d) => add('Offer', d.name));
  list(p.discountInfo?.applied).forEach((d) => add('Offer', d.name));
  return out;
}

export function buildFacets(products) {
  const groups = new Map();
  products.forEach((p) => traits(p).forEach((values, label) => {
    if (!groups.has(label)) groups.set(label, new Map());
    values.forEach((v) => groups.get(label).set(v, (groups.get(label).get(v) || 0) + 1));
  }));
  const facets = [...groups]
    // one value shared by every product cannot narrow anything, except an offer the shopper may look for
    .filter(([label, values]) => label === 'Offer' || values.size > 1 || [...values.values()][0] < products.length)
    .map(([label, values]) => ({ label, options: [...values].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value)) }));
  const prices = products.map(priceOf);
  const inStock = products.filter((p) => Number(p.stock) > 0).length;
  return {
    facets,
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
    ratings: [4, 3, 2, 1].filter((r) => products.some((p) => Number(p.rating ?? p.averageRating) >= r)),
    discounts: [10, 20, 30, 50].filter((d) => products.some((p) => percentOff(p) >= d)),
    availability: inStock > 0 && inStock < products.length,
  };
}

export const EMPTY_FILTERS = { minPrice: '', maxPrice: '', rating: '', discount: '', inStock: false, selected: {} };

export const activeFilterCount = (f) =>
  [f.minPrice !== '', f.maxPrice !== '', f.rating !== '', f.discount !== '', f.inStock].filter(Boolean).length
  + Object.values(f.selected).reduce((n, v) => n + v.length, 0);

/** All filters apply together (AND); several values inside one group widen it (OR). */
export function applyFilters(products, f) {
  const min = f.minPrice === '' ? null : Number(f.minPrice);
  const max = f.maxPrice === '' ? null : Number(f.maxPrice);
  const groups = Object.entries(f.selected).filter(([, v]) => v.length);
  return products.filter((p) => {
    const price = priceOf(p);
    if (min !== null && price < min) return false;
    if (max !== null && price > max) return false;
    if (f.inStock && !(Number(p.stock) > 0)) return false;
    if (f.rating !== '' && !(Number(p.rating ?? p.averageRating) >= Number(f.rating))) return false;
    if (f.discount !== '' && percentOff(p) < Number(f.discount)) return false;
    if (!groups.length) return true;
    const t = traits(p);
    return groups.every(([label, wanted]) => wanted.some((v) => t.get(label)?.has(v)));
  });
}
