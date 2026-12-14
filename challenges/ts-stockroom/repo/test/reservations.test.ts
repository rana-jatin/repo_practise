import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReservationBook } from '../src/reservations.ts';
import { InsufficientStockError } from '../src/errors.ts';
import { at, makeCatalog, makeInventory } from './fixtures.ts';

function setup() {
  const inv = makeInventory([
    ['KL-ASSAM-250', 'BLR-1', 50],
    ['KL-MASALA-250', 'BLR-1', 50],
    ['KL-DARJ-100', 'BLR-1', 20],
  ]);
  return new ReservationBook(inv, makeCatalog(), { holdMinutes: 30 });
}

test('every line of a batch order stays held for 30 minutes', () => {
  const book = setup();
  book.reserveOrder('ORD-1001', 'BLR-1', [
    { sku: 'KL-ASSAM-250', qty: 2 },
    { sku: 'KL-MASALA-250', qty: 1 },
    { sku: 'KL-DARJ-100', qty: 1 },
  ], at('10:00'));
  assert.deepEqual(
    book.active().map((r) => `${r.sku} until ${r.expiresAt.toISOString()}`),
    [
      'KL-ASSAM-250 until 2026-12-14T10:30:00.000Z',
      'KL-MASALA-250 until 2026-12-14T10:30:00.000Z',
      'KL-DARJ-100 until 2026-12-14T10:30:00.000Z',
    ],
  );
  assert.equal(book.available('KL-ASSAM-250', 'BLR-1'), 48);
});

test("reserving does not move the caller's clock", () => {
  const book = setup();
  const now = at('09:15');
  const hold = book.reserve({ orderId: 'ORD-1002', sku: 'KL-DARJ-100', warehouse: 'BLR-1', qty: 2 }, now);
  assert.equal(now.toISOString(), '2026-12-14T09:15:00.000Z');
  assert.equal(hold.createdAt.toISOString(), '2026-12-14T09:15:00.000Z');
  assert.equal(hold.expiresAt.toISOString(), '2026-12-14T09:45:00.000Z');
});

test('reserving an unknown SKU names the SKU', () => {
  const book = setup();
  assert.throws(
    () => book.reserve({ orderId: 'ORD-1003', sku: 'KL-OLD-500', warehouse: 'BLR-1', qty: 1 }, at('11:00')),
    { name: 'UnknownSkuError', message: /KL-OLD-500/ },
  );
});

test('cannot reserve more than is available', () => {
  const book = setup();
  book.reserve({ orderId: 'ORD-2001', sku: 'KL-DARJ-100', warehouse: 'BLR-1', qty: 18 }, at('12:00'));
  assert.throws(
    () => book.reserve({ orderId: 'ORD-2002', sku: 'KL-DARJ-100', warehouse: 'BLR-1', qty: 3 }, at('12:05')),
    (err: unknown) => err instanceof InsufficientStockError && err.available === 2,
  );
});
