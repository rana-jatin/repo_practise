"""Formatting helpers for Indian rupee amounts."""


def _group_indian(digits: str) -> str:
    """'1234567' -> '12,34,567' (last three digits, then groups of two)."""
    if len(digits) <= 3:
        return digits
    head, tail = digits[:-3], digits[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return ",".join(groups + [tail])


def format_inr(paise: int) -> str:
    """Format paise as rupees, e.g. 12345650 -> '₹1,23,456.50'."""
    sign = "-" if paise < 0 else ""
    rupees, rem = divmod(abs(paise), 100)
    return f"{sign}₹{_group_indian(str(rupees))}.{rem:02d}"


def discount_percent(mrp_paise: int, price_paise: int) -> int:
    """Whole-number discount off MRP, never negative. MRP 0 means no discount."""
    if mrp_paise <= 0 or price_paise >= mrp_paise:
        return 0
    return (mrp_paise - price_paise) * 100 // mrp_paise
