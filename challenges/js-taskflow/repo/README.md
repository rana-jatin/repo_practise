# taskflow

Small background-job toolkit used by the Uptick metrics worker. No dependencies.

## Setup

Needs Node.js 18 or newer.

```bash
npm test          # same as: node --test
```

## Modules

| File | What it does |
|---|---|
| `src/stats.js` | mean / percentile / summary for latency samples |
| `src/retry.js` | `retry(fn, { attempts, baseDelayMs })` with exponential backoff |
| `src/queue.js` | `JobQueue` - runs async jobs with a concurrency limit |
| `src/cache.js` | `LRUCache` with optional TTL |
| `src/report.js` | monthly duration report for finished job runs |
