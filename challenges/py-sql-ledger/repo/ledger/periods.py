"""Date-range helpers. spent_at is stored as 'YYYY-MM-DD HH:MM' text, so ranges are
built as half-open text bounds: start <= spent_at < end."""
from datetime import date, timedelta


def parse_month(month: str) -> date:
    year, mon = month.split("-")
    return date(int(year), int(mon), 1)


def next_month(first: date) -> date:
    if first.month == 12:
        return date(first.year + 1, 1, 1)
    return date(first.year, first.month + 1, 1)


def month_bounds(month: str):
    """'2026-11' -> ('2026-11-01', '2026-12-01')."""
    first = parse_month(month)
    return first.isoformat(), next_month(first).isoformat()


def day_bounds(start: date, end: date):
    """Inclusive calendar days -> half-open text bounds."""
    if end < start:
        raise ValueError("end date is before start date")
    return start.isoformat(), (end + timedelta(days=1)).isoformat()


def stamp(value) -> str:
    """Normalise a datetime or text into the stored 'YYYY-MM-DD HH:MM' form."""
    if hasattr(value, "strftime"):
        return value.strftime("%Y-%m-%d %H:%M")
    return str(value)[:16]
