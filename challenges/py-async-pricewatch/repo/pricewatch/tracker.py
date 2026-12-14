"""The worker loop: refresh best prices for a watchlist and raise alerts."""
import asyncio
from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Sequence

from .aggregator import summarise
from .alerts import AlertDispatcher, DispatchReport
from .fetcher import PriceFetcher
from .models import Alert, BestPrice, Product, Watch


@dataclass
class RunSummary:
    best: Dict[str, BestPrice] = field(default_factory=dict)
    alerts: List[Alert] = field(default_factory=list)
    report: DispatchReport = None


def build_alerts(best: Dict[str, BestPrice], watches: Iterable[Watch]) -> List[Alert]:
    """One alert per watch whose target is met by the current best offer."""
    alerts = []
    for watch in watches:
        bp = best.get(watch.sku)
        if bp is None or bp.offer is None:
            continue
        if bp.offer.landed_paise <= watch.target_paise:
            alerts.append(Alert(watch.user_id, watch.sku, watch.channel, bp.offer.landed_paise, bp.offer.seller))
    return alerts


class PriceTracker:
    def __init__(self, fetcher: PriceFetcher, dispatcher: AlertDispatcher, watches: Sequence[Watch] = ()):
        self.fetcher = fetcher
        self.dispatcher = dispatcher
        self.watches = list(watches)

    async def best_price(self, product: Product) -> BestPrice:
        result = await self.fetcher.fetch_offers(product.sku)
        return summarise(result)

    async def refresh(self, products: Sequence[Product]) -> Dict[str, BestPrice]:
        """Best price for every product, keyed by SKU. Products are fetched concurrently."""
        unique = list({p.sku: p for p in products}.values())
        tasks = [asyncio.create_task(self.best_price(p)) for p in unique]
        best: Dict[str, BestPrice] = {}
        for product, pending in zip(unique, asyncio.as_completed(tasks)):
            best[product.sku] = await pending
        return best

    async def run_once(self, products: Sequence[Product]) -> RunSummary:
        best = await self.refresh(products)
        alerts = build_alerts(best, self.watches)
        report = await self.dispatcher.dispatch(alerts)
        return RunSummary(best=best, alerts=alerts, report=report)
