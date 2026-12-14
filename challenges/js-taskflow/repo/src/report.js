'use strict';

const { summary } = require('./stats');

/** 'YYYY-MM' bucket for a Date, in UTC. */
function monthKey(date) {
  return `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
}

/**
 * Group job runs ({ finishedAt: ISO string, durationMs: number })
 * by month and summarise each month's durations.
 * Months come back in chronological order.
 */
function monthlyReport(runs) {
  const buckets = {};
  for (const run of runs) {
    const key = monthKey(new Date(run.finishedAt));
    (buckets[key] = buckets[key] || []).push(run.durationMs);
  }
  return Object.keys(buckets)
    .sort()
    .map((month) => ({ month, ...summary(buckets[month]) }));
}

module.exports = { monthKey, monthlyReport };
