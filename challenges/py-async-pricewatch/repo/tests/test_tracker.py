import asyncio

from fakes import FakeClock, FakeSellerAPI, FakeSleep, RecordingNotifier
from pricewatch import Alert, AlertDispatcher, PriceFetcher, PriceTracker, Watch

PRICES = {
    ("ShopKart", "DD-PHN-01"): 1549900,
    ("BazaarOne", "DD-PHN-01"): 1599900,
    ("MegaMart", "DD-PHN-01"): 1579900,
    ("ShopKart", "DD-CHG-65"): 99900,
    ("BazaarOne", "DD-CHG-65"): 89900,
    ("MegaMart", "DD-CHG-65"): 94900,
    ("ShopKart", "DD-EAR-02"): 329900,
    ("BazaarOne", "DD-EAR-02"): 339900,
    ("MegaMart", "DD-EAR-02"): 309900,
}
# The phone API is slow, the charger API is fast.
DELAYS = {"DD-PHN-01": 0.03, "DD-CHG-65": 0.003, "DD-EAR-02": 0.015}


def make_tracker(sellers, watches=()):
    api = FakeSellerAPI(PRICES, delays=DELAYS)
    fetcher = PriceFetcher(api, sellers, max_concurrency=16, sleep=FakeSleep())
    notifier = RecordingNotifier()
    dispatcher = AlertDispatcher(notifier, clock=FakeClock())
    return PriceTracker(fetcher, dispatcher, watches), notifier


def test_refresh_keeps_each_price_with_its_product(sellers, catalog):
    tracker, _ = make_tracker(sellers)

    best = asyncio.run(tracker.refresh([catalog["phone"], catalog["charger"], catalog["earbuds"]]))

    got = {sku: (bp.offer.seller, bp.offer.price_paise) for sku, bp in best.items()}
    assert got == {
        "DD-PHN-01": ("ShopKart", 1549900),
        "DD-CHG-65": ("BazaarOne", 89900),
        "DD-EAR-02": ("MegaMart", 309900),
    }


def test_alert_uses_the_right_products_price(sellers, catalog):
    watches = [
        Watch("user-asha", "DD-PHN-01", target_paise=1500000, channel="sms"),
        Watch("user-ravi", "DD-CHG-65", target_paise=99900, channel="sms"),
    ]
    tracker, notifier = make_tracker(sellers, watches)

    summary = asyncio.run(tracker.run_once([catalog["phone"], catalog["charger"], catalog["earbuds"]]))

    assert summary.alerts == [Alert("user-ravi", "DD-CHG-65", "sms", 89900, "BazaarOne")]
    assert [user for user, _ in notifier.sms] == ["user-ravi"]
