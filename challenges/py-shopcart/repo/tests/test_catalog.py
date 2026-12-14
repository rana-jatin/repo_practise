from decimal import Decimal

from shopcart import Product
from shopcart.catalog import paginate, search, sort_by_price, total_pages

CATALOG = [Product(f"SKU-{n:02d}", f"Item {n}", Decimal(n * 10)) for n in range(1, 24)]


def test_first_page_starts_with_first_product():
    page = paginate(CATALOG, 1, per_page=10)
    assert [p.sku for p in page][:2] == ["SKU-01", "SKU-02"]
    assert len(page) == 10


def test_total_pages():
    assert total_pages(23, 10) == 3
    assert total_pages(0, 10) == 1


def test_search_is_case_insensitive():
    assert [p.sku for p in search(CATALOG, "item 2")][:1] == ["SKU-02"]


def test_sort_by_price_descending():
    assert sort_by_price(CATALOG, descending=True)[0].sku == "SKU-23"
