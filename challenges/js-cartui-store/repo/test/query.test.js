import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuery, parseQuery, listingUrl } from '../src/query.js';

test('free delivery filter (0) is kept in the URL', () => {
  const qs = buildQuery({ cuisine: ['Biryani'], maxDeliveryFee: 0 });
  assert.equal(qs, 'cuisine=Biryani&maxDeliveryFee=0');
  assert.deepEqual(parseQuery(qs), { cuisine: ['Biryani'], maxDeliveryFee: 0 });
});

test('veg=false survives a round trip through the URL', () => {
  const filters = { veg: false, sort: 'rating' };
  assert.deepEqual(parseQuery(listingUrl(filters).split('?')[1]), filters);
});

test('values with spaces and ampersands are encoded', () => {
  const qs = buildQuery({ cuisine: ['North Indian', 'Chinese'], q: 'Rolls & Wraps' });
  assert.equal(qs, 'cuisine=North+Indian%2CChinese&q=Rolls+%26+Wraps');
  assert.deepEqual(parseQuery(`?${qs}`), { cuisine: ['North Indian', 'Chinese'], q: 'Rolls & Wraps' });
});

test('unset filters give a bare listing URL', () => {
  assert.equal(listingUrl({ cuisine: [], q: '', minRating: null, veg: undefined }), '/restaurants');
});
