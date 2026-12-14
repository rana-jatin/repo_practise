'use strict';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Call `fn` until it resolves, at most `attempts` times.
 * Waits baseDelayMs, 2*baseDelayMs, 4*baseDelayMs ... between tries.
 * Rejects with the last error if every attempt fails.
 */
async function retry(fn, { attempts = 3, baseDelayMs = 50, onRetry = () => {} } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt < attempts) {
        onRetry(err, attempt);
        await sleep(baseDelayMs * 2 ** (attempt - 1));
      }
    }
  }
  throw lastError;
}

module.exports = { retry, sleep };
