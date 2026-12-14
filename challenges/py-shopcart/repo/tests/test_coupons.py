from datetime import date
from decimal import Decimal

import pytest

from shopcart import Coupon, CouponError
from shopcart.coupons import validate_coupon

COUPON = Coupon("WEEKEND20", 20, date(2026, 12, 14), Decimal("500"))


def test_coupon_valid_before_expiry():
    assert validate_coupon(COUPON, Decimal("800"), date(2026, 12, 10))


def test_coupon_still_valid_on_its_last_day():
    assert validate_coupon(COUPON, Decimal("800"), date(2026, 12, 14))


def test_coupon_rejected_after_expiry():
    with pytest.raises(CouponError):
        validate_coupon(COUPON, Decimal("800"), date(2026, 12, 15))


def test_coupon_minimum_order():
    with pytest.raises(CouponError):
        validate_coupon(COUPON, Decimal("499.99"), date(2026, 12, 10))
