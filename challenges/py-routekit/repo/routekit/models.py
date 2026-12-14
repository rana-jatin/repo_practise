"""Plain data types shared across routekit."""
from __future__ import annotations

from dataclasses import dataclass, field


def parse_hhmm(text: str) -> int:
    """Convert "HH:MM" (24h) to minutes since midnight."""
    hours, minutes = text.strip().split(":")
    h, m = int(hours), int(minutes)
    if not (0 <= h <= 24 and 0 <= m < 60) or (h == 24 and m != 0):
        raise ValueError(f"bad time: {text!r}")
    return h * 60 + m


def format_hhmm(minutes: int) -> str:
    """Convert minutes since midnight back to "HH:MM"."""
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


@dataclass(frozen=True)
class GeoPoint:
    lat: float
    lng: float


@dataclass(frozen=True)
class TimeWindow:
    """A half-open window [start, end) in minutes since midnight."""

    start: int
    end: int

    def __post_init__(self) -> None:
        if self.end < self.start:
            raise ValueError(f"window ends before it starts: {self.start}-{self.end}")

    @classmethod
    def from_text(cls, start: str, end: str) -> "TimeWindow":
        return cls(parse_hhmm(start), parse_hhmm(end))

    @property
    def minutes(self) -> int:
        return self.end - self.start

    def label(self) -> str:
        return f"{format_hhmm(self.start)}-{format_hhmm(self.end)}"


@dataclass
class DeliverySlot:
    """A bookable delivery slot. Slots of a day are kept sorted by start."""

    slot_id: str
    start: int
    end: int
    capacity: int = 20
    booked: int = 0

    @property
    def is_open(self) -> bool:
        return self.booked < self.capacity

    def book(self) -> None:
        if not self.is_open:
            raise ValueError(f"slot {self.slot_id} is full")
        self.booked += 1


@dataclass
class Rider:
    rider_id: str
    name: str
    location: GeoPoint
    available: bool = True
    active_orders: list[str] = field(default_factory=list)
