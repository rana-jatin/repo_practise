"""Plain data classes shared by the worker. All money is integer paise."""
from dataclasses import dataclass, field
from typing import Dict, Optional


@dataclass(frozen=True)
class Product:
    sku: str
    name: str
    mrp_paise: int


@dataclass(frozen=True)
class Offer:
    seller: str
    sku: str
    price_paise: int
    shipping_paise: int = 0
    in_stock: bool = True

    @property
    def landed_paise(self) -> int:
        """What the customer actually pays: price plus shipping."""
        return self.price_paise + self.shipping_paise


@dataclass
class FetchResult:
    """Everything we learned about one SKU in one round of fetching."""
    sku: str
    offers: list = field(default_factory=list)
    failures: Dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class BestPrice:
    sku: str
    offer: Optional[Offer]
    sellers_checked: int
    failures: tuple = ()


@dataclass(frozen=True)
class Watch:
    """A user asked to be told when `sku` drops to `target_paise` or below."""
    user_id: str
    sku: str
    target_paise: int
    channel: str = "push"


@dataclass(frozen=True)
class Alert:
    user_id: str
    sku: str
    channel: str
    price_paise: int
    seller: str
