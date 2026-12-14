import asyncio

import pytest

from fakes import FakeSellerAPI, FakeSleep
from pricewatch import (
    PermanentSellerError,
    PriceFetcher,
    RetryPolicy,
    TransientSellerError,
    retry_async,
)

SKU = "DD-EAR-02"


def test_flaky_seller_recovers_within_retry_budget():
    api = FakeSellerAPI(
        {("BazaarOne", SKU): 329900},
        script={("BazaarOne", SKU): [
            TransientSellerError("BazaarOne", "HTTP 503"),
            TransientSellerError("BazaarOne", "HTTP 429 rate limited"),
        ]},
    )
    fetcher = PriceFetcher(api, ["BazaarOne"], retry=RetryPolicy(max_retries=2), sleep=FakeSleep())

    offer = asyncio.run(fetcher.fetch_offer("BazaarOne", SKU))

    assert offer.price_paise == 329900
    assert api.calls_for("BazaarOne", SKU) == 3


def test_backoff_delays_double_each_retry():
    sleep = FakeSleep()
    attempts = []

    async def op():
        attempts.append(1)
        if len(attempts) < 3:
            raise TransientSellerError("MegaMart", "HTTP 502")
        return "ok"

    policy = RetryPolicy(max_retries=2, base_delay=0.1, factor=2.0)
    assert asyncio.run(retry_async(op, policy, sleep=sleep)) == "ok"
    assert sleep.delays == [0.1, 0.2]


def test_permanent_error_is_not_retried():
    sleep = FakeSleep()
    attempts = []

    async def op():
        attempts.append(1)
        raise PermanentSellerError("MegaMart", "sku delisted")

    with pytest.raises(PermanentSellerError):
        asyncio.run(retry_async(op, RetryPolicy(max_retries=3), sleep=sleep))
    assert len(attempts) == 1
    assert sleep.delays == []
