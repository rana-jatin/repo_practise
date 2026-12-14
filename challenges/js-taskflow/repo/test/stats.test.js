'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { mean, percentile, summary } = require('../src/stats');

test('mean of samples', () => {
  assert.equal(mean([2, 4, 6]), 4);
  assert.equal(mean([]), 0);
});

test('p50 latency is correct when values have different digit counts', () => {
  const latencies = [120, 85, 9, 1500, 40];
  assert.equal(percentile(latencies, 50), 85);
});

test('summary reports p95 and max', () => {
  const s = summary([5, 30, 200, 7, 1000, 60, 45, 12, 80, 9]);
  assert.equal(s.max, 1000);
  assert.equal(s.p95, 1000);
  assert.equal(s.count, 10);
});
