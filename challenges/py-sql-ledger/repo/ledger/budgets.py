"""Budget tracking: how much of each category's monthly budget is used."""
from .db import rows_to_dicts
from .periods import month_bounds


def budget_usage(conn, month):
    """Every budget set for the month with what was spent against it."""
    lo, hi = month_bounds(month)
    rows = conn.execute(
        """SELECT c.name AS category,
                  b.limit_paise,
                  COALESCE(s.spent_paise, 0) AS spent_paise
           FROM budgets b
           JOIN categories c ON c.id = b.category_id
           LEFT JOIN (
               SELECT category_id, SUM(amount_paise) AS spent_paise
               FROM expenses
               WHERE spent_at >= ? AND spent_at < ?
               GROUP BY category_id
           ) s ON s.category_id = b.category_id
           WHERE b.month = ?
           ORDER BY c.name""",
        (lo, hi, month),
    ).fetchall()
    usage = rows_to_dicts(rows)
    for item in usage:
        item["used_pct"] = round(item["spent_paise"] * 100.0 / item["limit_paise"], 1)
        item["remaining_paise"] = item["limit_paise"] - item["spent_paise"]
    return usage


def budget_alerts(conn, month, threshold_pct=80):
    """Budgets at or above threshold_pct percent used, most used first."""
    hits = [
        u for u in budget_usage(conn, month)
        if u["spent_paise"] * 100 >= threshold_pct * u["limit_paise"]
    ]
    hits.sort(key=lambda u: (-u["used_pct"], u["category"]))
    for u in hits:
        u["level"] = "over" if u["spent_paise"] > u["limit_paise"] else "warning"
    return hits
