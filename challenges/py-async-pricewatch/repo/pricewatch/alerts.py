"""Send price-drop alerts to users over SMS, email and push."""
import time
from dataclasses import dataclass, field
from typing import Callable, Dict, List, Protocol, Tuple

from .models import Alert
from .money import format_inr

SMS_LIMIT = 160


class Notifier(Protocol):
    async def send_sms(self, user_id: str, text: str) -> None: ...
    async def send_email(self, user_id: str, subject: str, body: str) -> None: ...
    async def send_push_batch(self, messages: List[Tuple[str, str]]) -> None: ...


@dataclass
class DispatchReport:
    sent: List[Alert] = field(default_factory=list)
    skipped: List[Tuple[Alert, str]] = field(default_factory=list)


def render(alert: Alert, product_name: str = "") -> str:
    name = product_name or alert.sku
    return f"DealDekho: {name} is now {format_inr(alert.price_paise)} at {alert.seller}"


class AlertDispatcher:
    """Delivers alerts, at most one per (user, sku) per cooldown window.

    Push alerts are collected and sent in one batch call at the end of
    dispatch(); SMS and email go out one by one.
    """

    def __init__(
        self,
        notifier: Notifier,
        *,
        cooldown_seconds: float = 6 * 3600,
        clock: Callable[[], float] = time.time,
        product_names: Dict[str, str] = None,
    ):
        self.notifier = notifier
        self.cooldown = cooldown_seconds
        self._clock = clock
        self._last_sent: Dict[Tuple[str, str], float] = {}
        self.muted: set = set()
        self.product_names = dict(product_names or {})

    def _in_cooldown(self, alert: Alert) -> bool:
        last = self._last_sent.get((alert.user_id, alert.sku))
        return last is not None and self._clock() - last < self.cooldown

    def _mark_sent(self, alert: Alert, report: DispatchReport) -> None:
        self._last_sent[(alert.user_id, alert.sku)] = self._clock()
        report.sent.append(alert)

    async def _flush_pushes(self, pending: List[Alert], report: DispatchReport) -> None:
        if not pending:
            return
        messages = [(a.user_id, render(a, self.product_names.get(a.sku, ""))) for a in pending]
        await self.notifier.send_push_batch(messages)
        for alert in pending:
            self._mark_sent(alert, report)

    async def dispatch(self, alerts: List[Alert]) -> DispatchReport:
        report = DispatchReport()
        pending_push: List[Alert] = []
        seen = set()
        for alert in alerts:
            key = (alert.user_id, alert.sku)
            if alert.user_id in self.muted:
                report.skipped.append((alert, "muted"))
                continue
            if key in seen or self._in_cooldown(alert):
                report.skipped.append((alert, "cooldown"))
                continue
            seen.add(key)
            text = render(alert, self.product_names.get(alert.sku, ""))
            if alert.channel == "sms":
                await self.notifier.send_sms(alert.user_id, text[:SMS_LIMIT])
                self._mark_sent(alert, report)
            elif alert.channel == "email":
                subject = f"Price drop: {self.product_names.get(alert.sku, alert.sku)}"
                await self.notifier.send_email(alert.user_id, subject, text)
                self._mark_sent(alert, report)
            elif alert.channel == "push":
                pending_push.append(alert)
            else:
                report.skipped.append((alert, f"unknown channel {alert.channel!r}"))
        self._flush_pushes(pending_push, report)
        return report
