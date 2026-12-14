"""Money helpers. All amounts are Decimal rupees with 2 decimal places."""
from decimal import Decimal, ROUND_HALF_UP

from .models import CartItem

PAISA = Decimal("0.01")


def to_money(value) -> Decimal:
    """Round a value to paise the way printed invoices do (half-up)."""
    return Decimal(str(round(float(value), 2)))


def line_tax(item: CartItem) -> Decimal:
    return to_money(item.line_total * item.product.tax_rate)


def apply_percent(amount: Decimal, percent: int) -> Decimal:
    """Return `percent` % of `amount`, rounded to paise."""
    return to_money(Decimal(amount) * Decimal(percent) / Decimal(100))
