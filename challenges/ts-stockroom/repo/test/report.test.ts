import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stockValuation, topByValue } from '../src/report.ts';
import { makeCatalog, makeInventory } from './fixtures.ts';

function stock() {
  return makeInventory([
    ['KL-ASSAM-250', 'BLR-1', 200],
    ['KL-ASSAM-250', 'DEL-2', 100],
    ['KL-MASALA-250', 'BLR-1', 90],
    ['KL-GREEN-TB25', 'MUM-3', 120],
    ['KL-MUG-STEEL', 'BLR-1', 10],
    ['KL-DARJ-100', 'DEL-2', 4],
  ]);
}

test('stock report lists the most valuable SKUs first', () => {
  const report = stockValuation(makeCatalog(), stock());
  assert.deepEqual(
    report.rows.map((r) => `${r.sku} ${r.value}`),
    [
      'KL-ASSAM-250 ₹33,000.00',
      'KL-MASALA-250 ₹12,150.00',
      'KL-GREEN-TB25 ₹8,640.00',
      'KL-MUG-STEEL ₹1,800.00',
      'KL-DARJ-100 ₹1,240.00',
    ],
  );
});

test('top 3 SKUs by stock value', () => {
  assert.deepEqual(topByValue(makeCatalog(), stock(), 3), ['KL-ASSAM-250', 'KL-MASALA-250', 'KL-GREEN-TB25']);
});

test('SKUs missing from the catalog are listed as unpriced', () => {
  const inv = stock();
  inv.setOnHand('KL-SAMPLE-10', 'BLR-1', 50);
  const report = stockValuation(makeCatalog(), inv);
  assert.deepEqual(report.unpriced, ['KL-SAMPLE-10']);
  assert.equal(report.totalValuePaise, 5683000);
  assert.equal(report.totalValue, '₹56,830.00');
});
