'use strict';

/**
 * Least-recently-used cache with an optional time-to-live.
 * Reading a key with get() counts as using it.
 */
class LRUCache {
  constructor({ maxSize = 100, ttlMs = 0, now = () => Date.now() } = {}) {
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
    this.now = now;
    this.map = new Map(); // key -> { value, expiresAt }
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt && entry.expiresAt <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    const expiresAt = this.ttlMs ? this.now() + this.ttlMs : 0;
    this.map.set(key, { value, expiresAt });
    while (this.map.size > this.maxSize) {
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
  }

  has(key) {
    return this.get(key) !== undefined;
  }

  get size() {
    return this.map.size;
  }
}

module.exports = { LRUCache };
