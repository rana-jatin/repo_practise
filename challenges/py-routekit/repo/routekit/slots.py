"""Delivery slot lookups. A day's slots are a list sorted by start time."""
from __future__ import annotations

import bisect
from typing import Optional, Sequence

from .models import DeliverySlot


def find_slot(slots: Sequence[DeliverySlot], start: int) -> int:
    """Binary search for the slot that starts exactly at `start`.

    Returns its index, or -1 if no slot starts at that time.
    """
    lo, hi = 0, len(slots) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if slots[mid].start == start:
            return mid
        if slots[mid].start < start:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1


def next_open_slot(slots: Sequence[DeliverySlot], earliest: int) -> Optional[DeliverySlot]:
    """First slot starting at or after `earliest` that still has capacity."""
    starts = [s.start for s in slots]
    i = bisect.bisect_left(starts, earliest)
    for slot in slots[i:]:
        if slot.is_open:
            return slot
    return None


def book_slot(slots: Sequence[DeliverySlot], start: int) -> DeliverySlot:
    """Book one order into the slot starting at `start`."""
    i = find_slot(slots, start)
    if i < 0:
        raise LookupError(f"no slot starts at {start}")
    slots[i].book()
    return slots[i]


def build_day(open_at: int, close_at: int, length: int = 60, capacity: int = 20) -> list[DeliverySlot]:
    """Back-to-back slots of `length` minutes from open_at until close_at."""
    if length <= 0:
        raise ValueError("slot length must be positive")
    out = []
    t = open_at
    while t + length <= close_at:
        out.append(DeliverySlot(f"S{t // 60:02d}{t % 60:02d}", t, t + length, capacity))
        t += length
    return out
