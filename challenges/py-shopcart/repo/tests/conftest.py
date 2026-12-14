from decimal import Decimal

import pytest

from shopcart import Product


@pytest.fixture
def products():
    return {
        "rice": Product("SKU-RICE", "Basmati Rice 5kg", Decimal("640.00"), "grocery", Decimal("0.05")),
        "oil": Product("SKU-OIL", "Sunflower Oil 1L", Decimal("145.00"), "grocery", Decimal("0.05")),
        "soap": Product("SKU-SOAP", "Neem Soap", Decimal("40.00"), "personal-care"),
        "shampoo": Product("SKU-SHMP", "Herbal Shampoo", Decimal("199.00"), "personal-care"),
        "kettle": Product("SKU-KTL", "Electric Kettle", Decimal("1299.00"), "appliances"),
    }
