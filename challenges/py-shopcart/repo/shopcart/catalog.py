from typing import List

from .models import Product


def paginate(items: List[Product], page: int, per_page: int = 10) -> List[Product]:
    """Return the products on `page`. Pages are numbered from 1."""
    if page < 1 or per_page < 1:
        raise ValueError("page and per_page must be >= 1")
    start = page * per_page
    return items[start:start + per_page]


def total_pages(count: int, per_page: int = 10) -> int:
    return max(1, -(-count // per_page))


def search(products: List[Product], query: str) -> List[Product]:
    q = query.strip().lower()
    return [p for p in products if q in p.name.lower()]


def sort_by_price(products: List[Product], descending: bool = False) -> List[Product]:
    return sorted(products, key=lambda p: p.price, reverse=descending)
