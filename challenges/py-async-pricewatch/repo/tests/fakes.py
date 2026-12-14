"""Test doubles: a fake seller API, a recording notifier, a fake sleep and clock."""
import asyncio

from pricewatch import Offer, PermanentSellerError


class FakeSellerAPI:
    """Serves prices from a dict, with configurable latency and scripted failures.

    prices:  {(seller, sku): price_paise}
    delays:  {sku: seconds} or {(seller, sku): seconds}; default `default_delay`
    script:  {(seller, sku): [exception, exception, ...]} raised (in order) before answering
    """

    def __init__(self, prices, delays=None, script=None, default_delay=0.002, shipping=None):
        self.prices = dict(prices)
        self.delays = dict(delays or {})
        self.script = {k: list(v) for k, v in (script or {}).items()}
        self.default_delay = default_delay
        self.shipping = dict(shipping or {})
        self.calls = []
        self.active = 0
        self.max_active = 0

    def _delay(self, seller, sku):
        if (seller, sku) in self.delays:
            return self.delays[(seller, sku)]
        return self.delays.get(sku, self.default_delay)

    async def get_offer(self, seller, sku):
        self.calls.append((seller, sku))
        self.active += 1
        self.max_active = max(self.max_active, self.active)
        try:
            await asyncio.sleep(self._delay(seller, sku))
            queued = self.script.get((seller, sku))
            if queued:
                raise queued.pop(0)
            if (seller, sku) not in self.prices:
                raise PermanentSellerError(seller, f"sku {sku} not listed")
            return Offer(seller, sku, self.prices[(seller, sku)], self.shipping.get((seller, sku), 0))
        finally:
            self.active -= 1

    def calls_for(self, seller, sku):
        return sum(1 for c in self.calls if c == (seller, sku))


class RecordingNotifier:
    def __init__(self):
        self.sms = []
        self.emails = []
        self.push_batches = []

    async def send_sms(self, user_id, text):
        await asyncio.sleep(0)
        self.sms.append((user_id, text))

    async def send_email(self, user_id, subject, body):
        await asyncio.sleep(0)
        self.emails.append((user_id, subject, body))

    async def send_push_batch(self, messages):
        await asyncio.sleep(0)
        self.push_batches.append(list(messages))


class FakeSleep:
    """Records requested delays instead of waiting for them."""

    def __init__(self):
        self.delays = []

    async def __call__(self, seconds):
        self.delays.append(seconds)
        await asyncio.sleep(0)


class FakeClock:
    def __init__(self, start=1_000_000.0):
        self.now = start

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds
