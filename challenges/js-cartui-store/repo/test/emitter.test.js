import test from 'node:test';
import assert from 'node:assert/strict';
import { Emitter } from '../src/emitter.js';

test('a once() listener does not stop the next listener from running', () => {
  const bus = new Emitter();
  const log = [];
  bus.once('order:placed', (order) => log.push(`toast: Order ${order.id} placed`));
  bus.on('order:placed', () => log.push('cart cleared'));
  bus.on('order:placed', () => log.push('analytics sent'));
  bus.emit('order:placed', { id: 'TT-5531' });
  assert.deepEqual(log, ['toast: Order TT-5531 placed', 'cart cleared', 'analytics sent']);
});

test('the second order still clears the cart but shows no extra toast', () => {
  const bus = new Emitter();
  let cleared = 0;
  let toasts = 0;
  bus.once('order:placed', () => toasts++);
  bus.on('order:placed', () => cleared++);
  bus.emit('order:placed', { id: 'TT-1' });
  bus.emit('order:placed', { id: 'TT-2' });
  assert.equal(toasts, 1);
  assert.equal(cleared, 2, 'the cart must be cleared after every order');
});

test('off removes a listener and on returns an unsubscribe', () => {
  const bus = new Emitter();
  const seen = [];
  const handler = (m) => seen.push(`a:${m}`);
  bus.on('toast', handler);
  const stop = bus.on('toast', (m) => seen.push(`b:${m}`));
  bus.emit('toast', 'one');
  bus.off('toast', handler);
  stop();
  bus.emit('toast', 'two');
  assert.deepEqual(seen, ['a:one', 'b:one']);
  assert.equal(bus.listenerCount('toast'), 0);
});
