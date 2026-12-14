"""Money helpers. The database stores integer paise; people read rupees."""
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation


class MoneyError(ValueError):
    pass


def to_paise(rupees):
    """Convert '1,250.50', 1250.5 or Decimal('1250.50') into 125050 paise."""
    text = str(rupees).replace(",", "").replace("₹", "").strip()
    try:
        value = Decimal(text)
    except InvalidOperation as exc:
        raise MoneyError(f"not an amount: {rupees!r}") from exc
    paise = (value * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return int(paise)


def _group_indian(whole: str) -> str:
    """12345678 -> 1,23,45,678 (last three digits, then pairs)."""
    if len(whole) <= 3:
        return whole
    head, tail = whole[:-3], whole[-3:]
    pairs = []
    while len(head) > 2:
        pairs.insert(0, head[-2:])
        head = head[:-2]
    if head:
        pairs.insert(0, head)
    return ",".join(pairs) + "," + tail


def format_rupees(paise):
    """125050 -> '₹1,250.50'. Accepts int or float paise (averages can be fractional)."""
    value = (Decimal(str(paise)) / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    sign = "-" if value < 0 else ""
    whole, frac = f"{abs(value):.2f}".split(".")
    return f"{sign}₹{_group_indian(whole)}.{frac}"
