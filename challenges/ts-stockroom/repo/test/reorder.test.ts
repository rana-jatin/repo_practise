import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reorderSuggestions } from '../src/reorder.ts';
import { ReservationBook } from '../src/reservations.ts';
import { at, makeCatalog, makeInventory } from './fixtures.ts';

test('reorder suggestions round up to whole cartons', () => {
  const inv = makeInventory([
    ['KL-ASSAM-250', 'BLR-1', 50],
    ['KL-MASALA-250', 'BLR-1', 31],
    ['KL-DARJ-100', 'BLR-1', 0],
    ['KL-GREEN-TB25', 'BLR-1', 25],
    ['KL-MUG-STEEL', 'BLR-1', 5],
    ['KL-GIFT-DIWALI', 'BLR-1', 0],
  ]);
  const book = new ReservationBook(inv, makeCatalog());
  book.reserve({ orderId: 'ORD-3001', sku: 'KL-ASSAM-250', warehouse: 'BLR-1', qty: 15 }, at('08:00'));
  const plan = reorderSuggestions(makeCatalog(), book, 'BLR-1');
  assert.deepEqual(
    plan.map((s) => [s.sku, s.available, s.orderQty, s.cartons]),
    [
      ['KL-ASSAM-250', 35, 96, 4],
      ['KL-DARJ-100', 0, 36, 6],
      ['KL-MUG-STEEL', 5, 20, 2],
    ],
  );
});
