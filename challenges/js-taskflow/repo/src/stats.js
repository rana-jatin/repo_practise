'use strict';

/** Return a sorted copy of the samples (ascending). */
function sorted(samples) {
  return samples.slice().sort();
}

function mean(samples) {
  if (samples.length === 0) return 0;
  return samples.reduce((a, b) => a + b, 0) / samples.length;
}

/**
 * Nearest-rank percentile. p is in [0, 100].
 * percentile([..], 50) is the median, percentile([..], 95) is p95.
 */
function percentile(samples, p) {
  if (samples.length === 0) return 0;
  const s = sorted(samples);
  const rank = Math.ceil((p / 100) * s.length);
  return s[Math.max(0, rank - 1)];
}

function summary(samples) {
  return {
    count: samples.length,
    mean: Number(mean(samples).toFixed(2)),
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    max: samples.length ? Math.max(...samples) : 0,
  };
}

module.exports = { mean, percentile, summary, sorted };
