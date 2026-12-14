from datetime import date
from decimal import Decimal

from .coupons import validate_coupon
from .models import CartItem, Coupon, Product
from .pricing import apply_percent, line_tax, to_money


class Cart:
    def __init__(self, owner: str, items=[]):
        self.owner = owner
        self.items = items
        self.coupon = None

    # ----- editing -------------------------------------------------------
    def add(self, product: Product, quantity: int = 1) -> CartItem:
        if quantity < 1:
            raise ValueError("quantity must be positive")
        for item in self.items:
            if item.product.sku == product.sku:
                item.quantity += quantity
                return item
        item = CartItem(product, quantity)
        self.items.append(item)
        return item

    def remove(self, sku: str) -> None:
        self.items = [i for i in self.items if i.product.sku != sku]

    def remove_category(self, category: str) -> None:
        """Remove every item that belongs to `category`."""
        for item in self.items:
            if item.product.category == category:
                self.items.remove(item)

    def count(self) -> int:
        return sum(i.quantity for i in self.items)

    # ----- money ---------------------------------------------------------
    def subtotal(self) -> Decimal:
        return to_money(sum((i.line_total for i in self.items), Decimal("0")))

    def tax(self) -> Decimal:
        return to_money(sum((line_tax(i) for i in self.items), Decimal("0")))

    def apply_coupon(self, coupon: Coupon, today: date) -> None:
        validate_coupon(coupon, self.subtotal(), today)
        self.coupon = coupon

    def discount(self) -> Decimal:
        if self.coupon is None:
            return Decimal("0.00")
        return apply_percent(self.subtotal(), self.coupon.percent_off)

    def total(self) -> Decimal:
        return to_money(self.subtotal() - self.discount() + self.tax())
