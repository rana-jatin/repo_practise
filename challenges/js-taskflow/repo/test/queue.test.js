'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { JobQueue } = require('../src/queue');
const { sleep } = require('../src/retry');

test('never runs more jobs than the concurrency limit', async () => {
  const q = new JobQueue({ concurrency: 2 });
  let active = 0;
  let peak = 0;
  const job = async () => { active++; peak = Math.max(peak, active); await sleep(5); active--; return 1; };
  const results = await Promise.all([1, 2, 3, 4, 5].map(() => q.push(job)));
  assert.deepEqual(results, [1, 1, 1, 1, 1]);
  assert.equal(peak, 2);
});

test('queue keeps processing after a job fails', async () => {
  const q = new JobQueue({ concurrency: 1 });
  const failing = q.push(async () => { throw new Error('boom'); });
  await assert.rejects(failing, /boom/);
  const value = await Promise.race([
    q.push(async () => 'after'),
    sleep(300).then(() => 'stalled'),
  ]);
  assert.equal(value, 'after');
  assert.equal(q.stats().failed, 1);
});
