"""Fetch offers from many sellers concurrently."""
import asyncio
import logging
from typing import Awaitable, Callable, Optional, Sequence

from .cache import TTLCache
from .client import SellerClient
from .errors import SellerError, SellerTimeout
from .models import FetchResult, Offer
from .retry import RetryPolicy, retry_async

log = logging.getLogger("pricewatch.fetcher")


class PriceFetcher:
    """Fetches offers for SKUs from a fixed list of sellers.

    max_concurrency caps how many seller requests this fetcher has in flight
    at the same time, across every call made on it (seller APIs rate-limit
    per API key, and one worker owns one key).
    request_timeout applies to each single seller request.
    """

    def __init__(
        self,
        client: SellerClient,
        sellers: Sequence[str],
        *,
        max_concurrency: int = 4,
        request_timeout: float = 2.0,
        retry: RetryPolicy = RetryPolicy(),
        cache: Optional[TTLCache] = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ):
        if max_concurrency < 1:
            raise ValueError("max_concurrency must be at least 1")
        if not sellers:
            raise ValueError("need at least one seller")
        self.client = client
        self.sellers = list(dict.fromkeys(sellers))
        self.max_concurrency = max_concurrency
        self.request_timeout = request_timeout
        self.retry = retry
        self.cache = cache
        self._sleep = sleep
        self.requests_made = 0

    @property
    def _limiter(self) -> asyncio.Semaphore:
        return asyncio.Semaphore(self.max_concurrency)

    async def _request(self, seller: str, sku: str) -> Offer:
        async with self._limiter:
            self.requests_made += 1
            try:
                return await asyncio.wait_for(self.client.get_offer(seller, sku), self.request_timeout)
            except asyncio.TimeoutError:
                raise SellerTimeout(seller, f"no answer for {sku} in {self.request_timeout}s") from None

    async def fetch_offer(self, seller: str, sku: str) -> Offer:
        """One seller, one SKU: cache first, then the API with retries."""
        key = (seller, sku)
        if self.cache is not None:
            cached = self.cache.get(key)
            if cached is not None:
                return cached

        def log_retry(attempt: int, exc: Exception, delay: float) -> None:
            log.warning("retry %d for %s/%s after %s (waiting %.2fs)", attempt, seller, sku, exc, delay)

        offer = await retry_async(
            lambda: self._request(seller, sku), self.retry, sleep=self._sleep, on_retry=log_retry
        )
        if offer.sku != sku or offer.seller != seller:
            raise SellerError(seller, f"asked for {sku}, got {offer.seller}/{offer.sku}")
        if self.cache is not None:
            self.cache.set(key, offer)
        return offer

    async def fetch_offers(self, sku: str) -> FetchResult:
        """Ask every seller about `sku`.

        A seller that fails (after retries) is recorded in `failures` and
        skipped; the offers from the other sellers are still returned.
        """
        results = await asyncio.gather(*(self.fetch_offer(seller, sku) for seller in self.sellers))
        out = FetchResult(sku=sku)
        for seller, result in zip(self.sellers, results):
            if isinstance(result, SellerError):
                out.failures[seller] = result.message
            elif isinstance(result, BaseException):
                raise result
            else:
                out.offers.append(result)
        return out
