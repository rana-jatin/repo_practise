# pricewatch

The price-tracking worker behind **DealDekho**, a price-comparison app. Every few
minutes it asks each partner seller's API for the current price of every product
on users' watchlists, picks the best offer per product, and alerts users whose
target price has been met.

Everything is `asyncio`. Seller APIs are reached through an injectable client
(`get_offer(seller, sku)`), so tests run with fakes and no network.

## Setup

```bash
python -m pip install pytest
python -m pytest -q
```

(No pytest-asyncio needed: tests drive coroutines with `asyncio.run`.)

## Layout

| Module | What it does |
|---|---|
| `pricewatch/models.py` | Product, Offer, FetchResult, BestPrice, Watch, Alert (money in integer paise) |
| `pricewatch/errors.py` | Seller error types: transient (retry) vs permanent (don't) |
| `pricewatch/client.py` | The seller client interface and a dict-backed `StaticClient` |
| `pricewatch/retry.py` | `RetryPolicy` and `retry_async` (exponential backoff) |
| `pricewatch/cache.py` | `TTLCache` for recent offers |
| `pricewatch/fetcher.py` | `PriceFetcher`: concurrent, rate-limited, per-request timeout |
| `pricewatch/aggregator.py` | Ranking offers and picking the best one |
| `pricewatch/alerts.py` | `AlertDispatcher`: SMS, email and batched push, with cooldown |
| `pricewatch/tracker.py` | `PriceTracker`: refresh a watchlist and raise alerts |
| `pricewatch/money.py` | ₹ formatting with Indian digit grouping |

Test doubles live in `tests/fakes.py`.
