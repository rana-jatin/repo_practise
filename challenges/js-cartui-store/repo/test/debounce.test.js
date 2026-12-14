import test from 'node:test';
import assert from 'node:assert/strict';
import { debounce, throttle } from '../src/debounce.js';
import { createSearchBox } from '../src/searchBox.js';

test('search box sends one request after the user stops typing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const box = createSearchBox({
    search: async (q) => { requests.push(q); return [`${q} result`]; },
    wait: 300,
  });
  for (const text of ['bi', 'bir', 'biry', 'birya', 'biryani']) {
    box.onInput(text);
    t.mock.timers.tick(100);
  }
  t.mock.timers.tick(1000);
  assert.deepEqual(requests, ['biryani'], 'expected exactly one request, for the final text');
});

test('debounce calls the function once with the latest arguments', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  const save = debounce((draft) => calls.push(draft), 200);
  save('Ring the bell');
  t.mock.timers.tick(50);
  save('Ring the bell twice');
  t.mock.timers.tick(50);
  save('Leave at the door');
  t.mock.timers.tick(500);
  assert.deepEqual(calls, ['Leave at the door']);
});

test('search box ignores one-letter queries and clears results', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const shown = [];
  const box = createSearchBox({
    search: async (q) => { requests.push(q); return []; },
    onResults: (results, q) => shown.push([q, results.length]),
  });
  box.onInput('  p ');
  t.mock.timers.tick(1000);
  assert.deepEqual(requests, []);
  assert.deepEqual(shown, [['p', 0]]);
});

test('throttle runs the first call now and one trailing call later', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let clock = 0;
  const ys = [];
  const onScroll = throttle((y) => ys.push(y), 100, { now: () => clock });
  onScroll(10);
  clock = 30; onScroll(20);
  clock = 60; onScroll(30);
  clock = 100; t.mock.timers.tick(100);
  assert.deepEqual(ys, [10, 30]);
});
