"""Errors raised while talking to seller price APIs."""


class SellerError(Exception):
    """Base class for anything a seller API can fail with."""

    def __init__(self, seller: str, message: str):
        super().__init__(f"{seller}: {message}")
        self.seller = seller
        self.message = message


class TransientSellerError(SellerError):
    """Worth retrying: rate limits, 5xx responses, timeouts."""


class SellerTimeout(TransientSellerError):
    """The seller did not answer within the per-request timeout."""


class PermanentSellerError(SellerError):
    """Not worth retrying: unknown SKU, delisted product, bad credentials."""
