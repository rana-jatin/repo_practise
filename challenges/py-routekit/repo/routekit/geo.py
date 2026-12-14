"""Distance helpers."""
from __future__ import annotations

import math

from .models import GeoPoint

EARTH_RADIUS_KM = 6371.0088


def haversine_km(a: GeoPoint, b: GeoPoint) -> float:
    """Great-circle distance between two points in kilometres."""
    lat1, lng1 = math.radians(a.lat), math.radians(a.lng)
    lat2, lng2 = math.radians(b.lat), math.radians(b.lng)
    dlat = lat2 - lat1
    dlng = lng2 - lng1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(h))


def travel_minutes(distance_km: float, speed_kmph: float = 18.0) -> int:
    """Rough two-wheeler travel time, rounded up to the next whole minute."""
    if speed_kmph <= 0:
        raise ValueError("speed must be positive")
    return math.ceil(distance_km / speed_kmph * 60)
