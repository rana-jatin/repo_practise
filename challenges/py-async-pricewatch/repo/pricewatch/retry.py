"""Retry with exponential backoff for transient seller errors."""
import asyncio
from dataclasses import dataclass
from typing import Awaitable, Callable, Optional, TypeVar

from .errors import TransientSellerError

T = TypeVar("T")


@dataclass(frozen=True)
class RetryPolicy:
    """max_retries is the number of extra attempts after the first one.

    max_retries=2 means up to 3 calls in total.
    """
    max_retries: int = 2
    base_delay: float = 0.2
    factor: float = 2.0
    max_delay: float = 2.0

    def delay_for(self, retry_number: int) -> float:
        """Delay before retry number 1, 2, 3, ... (capped at max_delay)."""
        delay = self.base_delay * (self.factor ** (retry_number - 1))
        return min(delay, self.max_delay)


async def retry_async(
    op: Callable[[], Awaitable[T]],
    policy: RetryPolicy,
    *,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    on_retry: Optional[Callable[[int, Exception, float], None]] = None,
) -> T:
    """Await op(), retrying TransientSellerError per `policy`.

    Any other exception (including PermanentSellerError) is raised at once.
    When the retries run out, the last transient error is raised.
    """
    total_attempts = policy.max_retries
    for attempt in range(1, total_attempts + 1):
        try:
            return await op()
        except TransientSellerError as exc:
            if attempt >= total_attempts:
                raise
            delay = policy.delay_for(attempt)
            if on_retry is not None:
                on_retry(attempt, exc, delay)
            await sleep(delay)
    raise RuntimeError("retry loop exited without a result")
