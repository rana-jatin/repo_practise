'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { retry } = require('../src/retry');

test('resolves on first success without retrying', async () => {
  let calls = 0;
  const value = await retry(async () => { calls++; return 'ok'; }, { baseDelayMs: 1 });
  assert.equal(value, 'ok');
  assert.equal(calls, 1);
});

test('retries a flaky async job until it succeeds', async () => {
  let calls = 0;
  const flaky = async () => {
    calls++;
    if (calls < 3) throw new Error('ECONNRESET');
    return 'done';
  };
  const value = await retry(flaky, { attempts: 4, baseDelayMs: 1 });
  assert.equal(value, 'done');
  assert.equal(calls, 3);
});
