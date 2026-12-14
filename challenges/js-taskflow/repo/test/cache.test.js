'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { LRUCache } = require('../src/cache');

test('evicts the oldest entry when full', () => {
  const c = new LRUCache({ maxSize: 2 });
  c.set('a', 1);
  c.set('b', 2);
  c.set('c', 3);
  assert.equal(c.get('a'), undefined);
  assert.equal(c.size, 2);
});

test('reading a key keeps it from being evicted', () => {
  const c = new LRUCache({ maxSize: 2 });
  c.set('hot', 1);
  c.set('cold', 2);
  c.get('hot');
  c.set('new', 3);
  assert.equal(c.get('hot'), 1);
  assert.equal(c.get('cold'), undefined);
});

test('entries expire after ttl', () => {
  let t = 1000;
  const c = new LRUCache({ ttlMs: 50, now: () => t });
  c.set('k', 'v');
  t += 49;
  assert.equal(c.get('k'), 'v');
  t += 1;
  assert.equal(c.get('k'), undefined);
});
