import pytest

from pricewatch import Product

SELLERS = ["ShopKart", "BazaarOne", "MegaMart"]


@pytest.fixture
def sellers():
    return list(SELLERS)


@pytest.fixture
def catalog():
    return {
        "phone": Product("DD-PHN-01", "Nimbus 5G Phone 128GB", 1899900),
        "charger": Product("DD-CHG-65", "65W GaN Charger", 199900),
        "earbuds": Product("DD-EAR-02", "Pulse TWS Earbuds", 349900),
    }
