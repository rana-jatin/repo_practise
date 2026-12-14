'use strict';

const { EventEmitter } = require('node:events');

/**
 * Runs async jobs with at most `concurrency` running at once.
 * push(job) returns a promise for that job's result.
 * Emits 'idle' when nothing is running and nothing is waiting.
 */
class JobQueue extends EventEmitter {
  constructor({ concurrency = 2 } = {}) {
    super();
    this.concurrency = concurrency;
    this.running = 0;
    this.waiting = [];
    this.completed = 0;
    this.failed = 0;
  }

  push(job) {
    return new Promise((resolve, reject) => {
      this.waiting.push({ job, resolve, reject });
      this._next();
    });
  }

  _next() {
    while (this.running < this.concurrency && this.waiting.length > 0) {
      const { job, resolve, reject } = this.waiting.shift();
      this.running++;
      Promise.resolve()
        .then(job)
        .then((value) => {
          this.completed++;
          this.running--;
          resolve(value);
          this._next();
        })
        .catch((err) => {
          this.failed++;
          reject(err);
        });
    }
    if (this.running === 0 && this.waiting.length === 0) {
      this.emit('idle');
    }
  }

  stats() {
    return {
      running: this.running,
      waiting: this.waiting.length,
      completed: this.completed,
      failed: this.failed,
    };
  }
}

module.exports = { JobQueue };
