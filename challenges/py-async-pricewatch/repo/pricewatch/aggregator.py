"""Pick the best offer for a SKU."""
from typing import Iterable, List, Optional

from .models import BestPrice, FetchResult, Offer


def rank_offers(offers: Iterable[Offer]) -> List[Offer]:
    """In-stock offers, cheapest landed price first; ties broken by seller name."""
    usable = [o for o in offers if o.in_stock and o.price_paise > 0]
    return sorted(usable, key=lambda o: (o.landed_paise, o.seller))


def pick_best(offers: Iterable[Offer]) -> Optional[Offer]:
    ranked = rank_offers(offers)
    return ranked[0] if ranked else None


def summarise(result: FetchResult) -> BestPrice:
    return BestPrice(
        sku=result.sku,
        offer=pick_best(result.offers),
        sellers_checked=len(result.offers) + len(result.failures),
        failures=tuple(sorted(result.failures)),
    )
