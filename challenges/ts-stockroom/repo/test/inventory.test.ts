import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeInventory } from './fixtures.ts';

test('stock never goes below zero', () => {
  const inv = makeInventory([['KL-ASSAM-250', 'BLR-1', 5]]);
  assert.equal(inv.adjust('KL-ASSAM-250', 'BLR-1', 20, 'GRN-7781'), 25);
  assert.equal(inv.adjust('KL-ASSAM-250', 'BLR-1', -25, 'order ORD-1'), 0);
  assert.throws(() => inv.adjust('KL-ASSAM-250', 'BLR-1', -1, 'order ORD-2'), RangeError);
  assert.equal(inv.onHand('KL-ASSAM-250', 'BLR-1'), 0);
  assert.equal(inv.onHand('KL-ASSAM-250', 'DEL-2'), 0);
});
