from datetime import date
from decimal import Decimal

from shopcart import Cart, Coupon


def test_add_merges_same_sku(products):
    cart = Cart("asha")
    cart.add(products["soap"], 2)
    cart.add(products["soap"], 1)
    assert len(cart.items) == 1
    assert cart.count() == 3


def test_new_carts_are_independent(products):
    first = Cart("asha")
    first.add(products["rice"])
    second = Cart("ravi")
    assert second.items == []
    assert second.count() == 0


def test_remove_category_removes_every_item(products):
    cart = Cart("meera", [])
    cart.add(products["soap"])
    cart.add(products["shampoo"])
    cart.add(products["rice"])
    cart.remove_category("personal-care")
    assert [i.product.sku for i in cart.items] == ["SKU-RICE"]


def test_subtotal_and_total_with_coupon(products):
    cart = Cart("dev")
    cart.add(products["kettle"])
    cart.add(products["oil"], 2)
    coupon = Coupon("DIWALI10", 10, date(2026, 11, 30))
    cart.apply_coupon(coupon, today=date(2026, 11, 1))
    assert cart.subtotal() == Decimal("1589.00")
    assert cart.discount() == Decimal("158.90")
    assert cart.tax() == Decimal("248.32")
    assert cart.total() == Decimal("1678.42")
