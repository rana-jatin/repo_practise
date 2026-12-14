"""A tiny in-memory TTL cache for seller offers."""
import time
from typing import Any, Callable, Dict, Hashable, Optional, Tuple


class TTLCache:
    def __init__(self, ttl_seconds: float, clock: Callable[[], float] = time.monotonic, max_items: int = 10_000):
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds must be positive")
        self.ttl = ttl_seconds
        self._clock = clock
        self._max_items = max_items
        self._data: Dict[Hashable, Tuple[float, Any]] = {}
        self.hits = 0
        self.misses = 0

    def get(self, key: Hashable) -> Optional[Any]:
        entry = self._data.get(key)
        if entry is None:
            self.misses += 1
            return None
        expires_at, value = entry
        if self._clock() >= expires_at:
            del self._data[key]
            self.misses += 1
            return None
        self.hits += 1
        return value

    def set(self, key: Hashable, value: Any) -> None:
        if key not in self._data and len(self._data) >= self._max_items:
            self.purge_expired()
            if len(self._data) >= self._max_items:
                oldest = min(self._data, key=lambda k: self._data[k][0])
                del self._data[oldest]
        self._data[key] = (self._clock() + self.ttl, value)

    def invalidate(self, key: Hashable) -> None:
        self._data.pop(key, None)

    def purge_expired(self) -> int:
        now = self._clock()
        stale = [k for k, (exp, _) in self._data.items() if now >= exp]
        for k in stale:
            del self._data[k]
        return len(stale)

    def __len__(self) -> int:
        return len(self._data)
