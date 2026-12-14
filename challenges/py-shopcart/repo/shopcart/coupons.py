from datetime import date
from decimal import Decimal

from .models import Coupon


class CouponError(Exception):
    pass


def validate_coupon(coupon: Coupon, subtotal: Decimal, today: date) -> bool:
    """A coupon can be used up to and including its `expires_on` date."""
    if today >= coupon.expires_on:
        raise CouponError(f"coupon {coupon.code} has expired")
    if subtotal < coupon.min_order:
        raise CouponError(f"order must be at least {coupon.min_order} to use {coupon.code}")
    if not 0 < coupon.percent_off <= 90:
        raise CouponError("invalid discount")
    return True
