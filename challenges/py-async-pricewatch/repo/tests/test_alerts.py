import asyncio

from fakes import FakeClock, RecordingNotifier
from pricewatch import Alert, AlertDispatcher, format_inr, pick_best, Offer


def test_push_alert_reaches_user():
    notifier = RecordingNotifier()
    dispatcher = AlertDispatcher(notifier, clock=FakeClock(), product_names={"DD-CHG-65": "65W GaN Charger"})
    alert = Alert("user-asha", "DD-CHG-65", "push", 89900, "ShopKart")

    report = asyncio.run(dispatcher.dispatch([alert]))

    assert notifier.push_batches == [[("user-asha", "DealDekho: 65W GaN Charger is now ₹899.00 at ShopKart")]]
    assert report.sent == [alert]


def test_mixed_channels_all_delivered():
    notifier = RecordingNotifier()
    dispatcher = AlertDispatcher(notifier, clock=FakeClock())
    alerts = [
        Alert("user-ravi", "DD-PHN-01", "sms", 1549900, "ShopKart"),
        Alert("user-meera", "DD-PHN-01", "email", 1549900, "ShopKart"),
        Alert("user-kabir", "DD-PHN-01", "push", 1549900, "ShopKart"),
    ]

    report = asyncio.run(dispatcher.dispatch(alerts))

    assert len(notifier.sms) == 1 and len(notifier.emails) == 1
    assert [user for user, _ in sum(notifier.push_batches, [])] == ["user-kabir"]
    assert len(report.sent) == 3


def test_cooldown_blocks_repeat_sms():
    notifier = RecordingNotifier()
    clock = FakeClock()
    dispatcher = AlertDispatcher(notifier, cooldown_seconds=3600, clock=clock)
    alert = Alert("user-ravi", "DD-PHN-01", "sms", 1549900, "ShopKart")

    asyncio.run(dispatcher.dispatch([alert]))
    clock.advance(600)
    report = asyncio.run(dispatcher.dispatch([alert]))
    clock.advance(3600)
    asyncio.run(dispatcher.dispatch([alert]))

    assert report.skipped == [(alert, "cooldown")]
    assert len(notifier.sms) == 2


def test_format_inr_and_best_offer():
    assert format_inr(1234565050) == "₹1,23,45,650.50"
    assert format_inr(89900) == "₹899.00"
    offers = [
        Offer("ShopKart", "X", 49900, shipping_paise=9900),
        Offer("BazaarOne", "X", 54900),
        Offer("MegaMart", "X", 39900, in_stock=False),
    ]
    assert pick_best(offers).seller == "BazaarOne"
