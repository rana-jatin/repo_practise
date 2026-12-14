# shopcart

Pricing and cart engine used by the KiranaKart checkout service.

## Setup

```bash
python -m pip install pytest
python -m pytest -q
```

## Layout

| Module | What it does |
|---|---|
| `shopcart/models.py` | Product, CartItem, Coupon data classes |
| `shopcart/cart.py` | The `Cart` - add/remove items, subtotal, tax, discount, total |
| `shopcart/pricing.py` | Money rounding and percentage helpers |
| `shopcart/coupons.py` | Coupon validation rules |
| `shopcart/catalog.py` | Product listing: pagination, search, sorting |
| `shopcart/inventory.py` | Stock reservations |
| `shopcart/invoice.py` | Plain-text invoice rendering |

All money is `Decimal` rupees with two decimal places. Invoices round half-up to the paisa.
