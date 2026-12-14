'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { monthKey, monthlyReport } = require('../src/report');

test('monthKey uses calendar months', () => {
  assert.equal(monthKey(new Date('2026-01-15T10:00:00Z')), '2026-01');
  assert.equal(monthKey(new Date('2026-12-31T23:00:00Z')), '2026-12');
});

test('monthly report is in chronological order', () => {
  const runs = [
    { finishedAt: '2026-10-02T00:00:00Z', durationMs: 30 },
    { finishedAt: '2026-09-05T00:00:00Z', durationMs: 10 },
    { finishedAt: '2026-11-20T00:00:00Z', durationMs: 20 },
  ];
  assert.deepEqual(monthlyReport(runs).map((r) => r.month), ['2026-09', '2026-10', '2026-11']);
});
