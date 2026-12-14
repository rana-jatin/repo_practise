import test from 'node:test';
import assert from 'node:assert/strict';
import { formatINR, formatRelative, formatEta } from '../src/format.js';

const NOW = new Date('2026-12-14T12:00:00Z');
const minutesAgo = (m) => new Date(NOW.getTime() - m * 60 * 1000);

test('relative time uses singular units', () => {
  assert.equal(formatRelative(minutesAgo(1), NOW), '1 minute ago');
  assert.equal(formatRelative(minutesAgo(60), NOW), '1 hour ago');
  assert.equal(formatRelative(minutesAgo(24 * 60), NOW), '1 day ago');
});

test('delivery ETA says in 1 minute', () => {
  assert.equal(formatRelative(minutesAgo(-1), NOW), 'in 1 minute');
  assert.equal(formatRelative(minutesAgo(-12), NOW), 'in 12 minutes');
});

test('relative time for plurals and very recent orders', () => {
  assert.equal(formatRelative(minutesAgo(5), NOW), '5 minutes ago');
  assert.equal(formatRelative(new Date(NOW.getTime() - 20 * 1000), NOW), 'just now');
  assert.equal(formatRelative(minutesAgo(3 * 60), NOW), '3 hours ago');
});

test('rupees use Indian digit grouping', () => {
  assert.equal(formatINR(10495000), '₹1,04,950.00');
  assert.equal(formatINR(104950, { whole: true }), '₹1,050');
  assert.equal(formatINR(NaN), '');
  assert.equal(formatEta(25, 30), '25-30 min');
});
