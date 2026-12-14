"""Customer availability windows ("I'm home 9-10 and 10-11")."""
from __future__ import annotations

from typing import Iterable

from .models import TimeWindow


def merge_windows(windows: Iterable[TimeWindow]) -> list[TimeWindow]:
    """Merge overlapping or touching windows into the fewest windows.

    Windows are half-open, so 09:00-10:00 and 10:00-11:00 leave no gap
    and become one window 09:00-11:00. The result is sorted by start.
    """
    ordered = sorted(windows, key=lambda w: (w.start, w.end))
    merged: list[TimeWindow] = []
    for w in ordered:
        if merged and w.start < merged[-1].end:
            last = merged[-1]
            merged[-1] = TimeWindow(last.start, max(last.end, w.end))
        else:
            merged.append(w)
    return merged


def total_minutes(windows: Iterable[TimeWindow]) -> int:
    """Total minutes covered, counting overlaps once."""
    return sum(w.minutes for w in merge_windows(windows))


def fits(window: TimeWindow, windows: Iterable[TimeWindow]) -> bool:
    """True if `window` lies fully inside one of the (merged) windows."""
    return any(w.start <= window.start and window.end <= w.end for w in merge_windows(windows))
