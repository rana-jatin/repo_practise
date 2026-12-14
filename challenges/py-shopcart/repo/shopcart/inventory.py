class OutOfStock(Exception):
    pass


class Inventory:
    """In-memory stock levels keyed by SKU."""

    def __init__(self, stock=None):
        self._stock = dict(stock or {})
        self._reserved = {}

    def available(self, sku: str) -> int:
        return self._stock.get(sku, 0) - self._reserved.get(sku, 0)

    def reserve(self, sku: str, qty: int) -> None:
        if qty > self.available(sku):
            raise OutOfStock(sku)
        self._reserved[sku] = self._reserved.get(sku, 0) + qty

    def release(self, sku: str, qty: int) -> None:
        self._reserved[sku] = max(0, self._reserved.get(sku, 0) - qty)

    def commit(self, sku: str, qty: int) -> None:
        self.release(sku, qty)
        self._stock[sku] = self._stock.get(sku, 0) - qty
