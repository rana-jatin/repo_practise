/**
 * Filter state <-> URL query string for the restaurant listing page, so a
 * filtered list can be bookmarked and shared.
 *
 *   buildQuery({ cuisine: ['North Indian', 'Chinese'], veg: true, sort: 'rating' })
 *     -> "cuisine=North+Indian%2CChinese&sort=rating&veg=true"
 *
 * Keys are sorted so the same filters always produce the same URL (better caching).
 * null, undefined, '' and [] mean "filter not set" and are left out.
 */
const NUMBER_KEYS = new Set(['maxDeliveryFee', 'minRating', 'maxPrice', 'page']);
const BOOLEAN_KEYS = new Set(['veg', 'openNow', 'offers']);
const LIST_KEYS = new Set(['cuisine', 'tags']);

function isUnset(value) {
  return !value || (Array.isArray(value) && value.length === 0);
}

export function buildQuery(filters = {}) {
  const params = new URLSearchParams();
  for (const key of Object.keys(filters).sort()) {
    const value = filters[key];
    if (isUnset(value)) continue;
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  return params.toString();
}

export function parseQuery(search = '') {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const filters = {};
  for (const [key, raw] of params) {
    if (raw === '') continue;
    if (NUMBER_KEYS.has(key)) {
      const n = Number(raw);
      if (Number.isFinite(n)) filters[key] = n;
    } else if (BOOLEAN_KEYS.has(key)) {
      if (raw === 'true' || raw === 'false') filters[key] = raw === 'true';
    } else if (LIST_KEYS.has(key)) {
      filters[key] = raw.split(',').map((s) => s.trim()).filter(Boolean);
    } else {
      filters[key] = raw;
    }
  }
  return filters;
}

/** "/restaurants?cuisine=..." or just "/restaurants" when no filter is set. */
export function listingUrl(filters, base = '/restaurants') {
  const qs = buildQuery(filters);
  return qs ? `${base}?${qs}` : base;
}
