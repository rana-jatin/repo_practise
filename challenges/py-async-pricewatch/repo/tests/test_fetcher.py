import asyncio
import time

import pytest

from fakes import FakeSellerAPI, FakeSleep
from pricewatch import PriceFetcher, RetryPolicy, SellerTimeout, TTLCache

SKU = "DD-PHN-01"


def test_one_seller_down_does_not_drop_other_offers(sellers):
    api = FakeSellerAPI({("ShopKart", SKU): 1549900, ("BazaarOne", SKU): 1599900})
    fetcher = PriceFetcher(api, sellers, sleep=FakeSleep())

    result = asyncio.run(fetcher.fetch_offers(SKU))

    assert sorted(o.seller for o in result.offers) == ["BazaarOne", "ShopKart"]


def test_failed_seller_is_listed_in_failures(sellers):
    api = FakeSellerAPI({("ShopKart", SKU): 1549900, ("BazaarOne", SKU): 1599900})
    fetcher = PriceFetcher(api, sellers, sleep=FakeSleep())

    result = asyncio.run(fetcher.fetch_offers(SKU))

    assert result.failures == {"MegaMart": f"sku {SKU} not listed"}


def test_concurrent_requests_stay_within_limit():
    sellers = [f"seller-{n}" for n in range(8)]
    api = FakeSellerAPI({(s, SKU): 1500000 + n for n, s in enumerate(sellers)}, default_delay=0.01)
    fetcher = PriceFetcher(api, sellers, max_concurrency=3, sleep=FakeSleep())

    result = asyncio.run(fetcher.fetch_offers(SKU))

    assert len(result.offers) == 8
    assert api.max_active <= 3, f"{api.max_active} requests were in flight at once (limit is 3)"


def test_cached_offer_skips_the_api(sellers):
    api = FakeSellerAPI({(s, SKU): 1500000 for s in sellers})
    fetcher = PriceFetcher(api, ["ShopKart"], cache=TTLCache(60), sleep=FakeSleep())

    async def twice():
        first = await fetcher.fetch_offer("ShopKart", SKU)
        second = await fetcher.fetch_offer("ShopKart", SKU)
        return first, second

    first, second = asyncio.run(twice())
    assert first == second
    assert api.calls_for("ShopKart", SKU) == 1


def test_slow_seller_times_out_per_request():
    api = FakeSellerAPI({("ShopKart", SKU): 1500000}, delays={SKU: 0.05})
    fetcher = PriceFetcher(
        api, ["ShopKart"], request_timeout=0.01, retry=RetryPolicy(max_retries=1), sleep=FakeSleep()
    )

    started = time.perf_counter()
    with pytest.raises(SellerTimeout):
        asyncio.run(fetcher.fetch_offer("ShopKart", SKU))
    assert time.perf_counter() - started < 0.2
