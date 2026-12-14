from decimal import Decimal

from shopcart import CartItem, Product
from shopcart.pricing import apply_percent, line_tax, to_money


def test_to_money_keeps_two_places():
    assert to_money(Decimal("12.5")) == Decimal("12.50")
    assert str(to_money(Decimal("7"))) == "7.00"


def test_tax_rounds_half_up_to_the_paisa():
    # 52.25 * 18% = 9.405 -> printed invoices show 9.41
    item = CartItem(Product("SKU-X", "Pressure Cooker Gasket", Decimal("52.25")), 1)
    assert line_tax(item) == Decimal("9.41")


def test_apply_percent():
    assert apply_percent(Decimal("200.00"), 15) == Decimal("30.00")
