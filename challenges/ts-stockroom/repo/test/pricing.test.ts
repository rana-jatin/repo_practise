import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceLine, priceOrder } from '../src/pricing.ts';
import { formatRupees } from '../src/money.ts';
import { makeCatalog } from './fixtures.ts';

test('7% subscriber discount is billed to the paisa', () => {
  const line = priceLine(makeCatalog(), { sku: 'KL-MASALA-250', qty: 1, discountPct: 7 });
  assert.equal(line.grossPaise, 29900);
  assert.equal(line.netPaise, 27807, 'finance sheet: Rs 299.00 less 7% = Rs 278.07');
  assert.equal(line.discountPaise, 2093);
});

test("invoice total matches finance's sheet for a mixed basket", () => {
  const invoice = priceOrder(makeCatalog(), [
    { sku: 'KL-MASALA-250', qty: 1, discountPct: 7 },
    { sku: 'KL-DARJ-100', qty: 1, discountPct: 7 },
    { sku: 'KL-ASSAM-250', qty: 3, discountPct: 34 },
    { sku: 'KL-MUG-STEEL', qty: 2 },
  ]);
  assert.deepEqual(invoice.lines.map((l) => l.netPaise), [27807, 60357, 49302, 79800]);
  assert.equal(invoice.subtotalPaise, 217266);
  assert.equal(invoice.gstPaise, 21237);
  assert.equal(formatRupees(invoice.totalPaise), '₹2,385.03');
});

test('pricing an unknown SKU names the SKU', () => {
  assert.throws(
    () => priceOrder(makeCatalog(), [
      { sku: 'KL-ASSAM-250', qty: 1 },
      { sku: 'KL-OLD-500', qty: 2 },
    ]),
    { name: 'UnknownSkuError', message: /KL-OLD-500/ },
  );
});

test('rupee amounts use Indian digit grouping', () => {
  assert.equal(formatRupees(12345678), '₹1,23,456.78');
  assert.equal(formatRupees(99), '₹0.99');
  assert.equal(formatRupees(1000000000), '₹1,00,00,000.00');
  assert.equal(formatRupees(-24900), '-₹249.00');
});
