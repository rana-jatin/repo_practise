"""Picking riders for a new order."""
from __future__ import annotations

import heapq
from typing import Iterable

from .geo import haversine_km
from .models import GeoPoint, Rider

MAX_ACTIVE_ORDERS = 2


def is_assignable(rider: Rider) -> bool:
    return rider.available and len(rider.active_orders) < MAX_ACTIVE_ORDERS


def nearest_riders(
    riders: Iterable[Rider], pickup: GeoPoint, k: int = 3, max_km: float = 5.0
) -> list[tuple[Rider, float]]:
    """The k closest assignable riders within max_km of the pickup point.

    Returns (rider, distance_km) pairs, closest first. Ties are broken by rider_id
    so the result is stable.
    """
    if k <= 0:
        return []
    candidates = []
    for rider in riders:
        if not is_assignable(rider):
            continue
        km = haversine_km(rider.location, pickup)
        if km <= max_km:
            candidates.append((km, rider.rider_id, rider))
    best = heapq.nsmallest(k, candidates, key=lambda c: (c[0], c[1]))
    return [(rider, round(km, 3)) for km, _, rider in best]


def assign(rider: Rider, order_id: str) -> None:
    if not is_assignable(rider):
        raise ValueError(f"rider {rider.rider_id} cannot take more orders")
    rider.active_orders.append(order_id)
