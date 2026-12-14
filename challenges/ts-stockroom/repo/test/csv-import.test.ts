import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importCounts } from '../src/csv-import.ts';
import { makeInventory } from './fixtures.ts';

const CYCLE_COUNT = [
  'sku,warehouse,counted',
  'KL-ASSAM-250,BLR-1,118',
  'KL-MASALA-250,DEL-2,0',
  'KL-DARJ-100,DEL-2,',
].join('\n');

function opening() {
  return makeInventory([
    ['KL-ASSAM-250', 'BLR-1', 120],
    ['KL-MASALA-250', 'DEL-2', 14],
    ['KL-DARJ-100', 'DEL-2', 9],
  ]);
}

test('a counted zero sets stock to zero', () => {
  const inv = opening();
  importCounts(CYCLE_COUNT, inv);
  assert.equal(inv.onHand('KL-ASSAM-250', 'BLR-1'), 118);
  assert.equal(inv.onHand('KL-MASALA-250', 'DEL-2'), 0, 'the shelf was counted empty');
});

test('zero counts are listed in the import summary', () => {
  const summary = importCounts(CYCLE_COUNT, opening());
  assert.deepEqual(summary, {
    updated: 2,
    skipped: 1,
    zeroed: ['KL-MASALA-250@DEL-2'],
    errors: [],
  });
});

test('blank counts are skipped and bad rows are reported', () => {
  const inv = opening();
  const csv = [
    'sku,warehouse,counted',
    'KL-DARJ-100,DEL-2,',
    'KL-ASSAM-250,PUN-9,40',
    'KL-ASSAM-250,BLR-1,12.5',
    'KL-ASSAM-250,BLR-1,110',
  ].join('\r\n');
  const summary = importCounts(csv, inv);
  assert.equal(inv.onHand('KL-DARJ-100', 'DEL-2'), 9);
  assert.equal(inv.onHand('KL-ASSAM-250', 'BLR-1'), 110);
  assert.equal(summary.skipped, 1);
  assert.deepEqual(summary.errors.map((e) => e.line), [3, 4]);
});
