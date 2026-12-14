"""Caching for the (paid, rate-limited) geocoding API."""
from __future__ import annotations

from collections import OrderedDict
from typing import Callable, Generic, Hashable, Optional, TypeVar

from .models import GeoPoint

K = TypeVar("K", bound=Hashable)
V = TypeVar("V")


class LRUCache(Generic[K, V]):
    """A fixed-size least-recently-used cache.

    Both get() hits and put() count as a "use". When the cache is full the
    entry that was used longest ago is evicted.
    """

    def __init__(self, capacity: int) -> None:
        if capacity <= 0:
            raise ValueError("capacity must be positive")
        self.capacity = capacity
        self._data: "OrderedDict[K, V]" = OrderedDict()
        self.hits = 0
        self.misses = 0

    def get(self, key: K) -> Optional[V]:
        if key not in self._data:
            self.misses += 1
            return None
        self.hits += 1
        return self._data[key]

    def put(self, key: K, value: V) -> None:
        if key in self._data:
            self._data.move_to_end(key)
        self._data[key] = value
        if len(self._data) > self.capacity:
            self._data.popitem(last=False)

    def keys(self) -> list[K]:
        """Keys from least to most recently used."""
        return list(self._data)

    def __contains__(self, key: object) -> bool:
        return key in self._data

    def __len__(self) -> int:
        return len(self._data)


def normalise_address(address: str) -> str:
    """Collapse case and whitespace so equal addresses share a cache entry."""
    return " ".join(address.lower().replace(",", " ").split())


class GeocodeCache:
    """Wraps a geocoder function with an LRU cache keyed on the normalised address."""

    def __init__(self, geocoder: Callable[[str], GeoPoint], capacity: int = 1000) -> None:
        self._geocoder = geocoder
        self._cache: LRUCache[str, GeoPoint] = LRUCache(capacity)
        self.api_calls = 0

    def lookup(self, address: str) -> GeoPoint:
        key = normalise_address(address)
        point = self._cache.get(key)
        if point is None:
            self.api_calls += 1
            point = self._geocoder(address)
            self._cache.put(key, point)
        return point

    @property
    def cache(self) -> LRUCache[str, GeoPoint]:
        return self._cache
