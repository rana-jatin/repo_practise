"""The interface the worker uses to talk to seller price APIs.

Production wires in an HTTP client; tests pass fakes. Anything with an
`async def get_offer(seller, sku) -> Offer` method works.
"""
import asyncio
from typing import Dict, Protocol, Tuple

from .errors import PermanentSellerError
from .models import Offer


class SellerClient(Protocol):
    async def get_offer(self, seller: str, sku: str) -> Offer:
        ...


class StaticClient:
    """Serves offers from a dict. Handy for local runs and demos."""

    def __init__(self, offers: Dict[Tuple[str, str], Offer], latency: float = 0.0):
        self._offers = dict(offers)
        self._latency = latency

    async def get_offer(self, seller: str, sku: str) -> Offer:
        if self._latency:
            await asyncio.sleep(self._latency)
        try:
            return self._offers[(seller, sku)]
        except KeyError:
            raise PermanentSellerError(seller, f"sku {sku} not listed") from None
