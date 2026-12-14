from dataclasses import dataclass
from datetime import date
from decimal import Decimal


@dataclass(frozen=True)
class Product:
    sku: str
    name: str
    price: Decimal
    category: str = "general"
    tax_rate: Decimal = Decimal("0.18")


@dataclass
class CartItem:
    product: Product
    quantity: int = 1

    @property
    def line_total(self) -> Decimal:
        return self.product.price * self.quantity


@dataclass(frozen=True)
class Coupon:
    code: str
    percent_off: int
    expires_on: date          # last day the coupon can be used
    min_order: Decimal = Decimal("0")
