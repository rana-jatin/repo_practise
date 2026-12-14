"""Finance reports. Every function returns plain dicts with money in paise."""
from .db import rows_to_dicts
from .periods import month_bounds
from .repository import ExpenseRepository, UserRepository


def monthly_spend_by_category(conn, month):
    """Spend per category for a month. Every category is listed, including ones with
    nothing spent, biggest spend first."""
    lo, hi = month_bounds(month)
    rows = conn.execute(
        """SELECT c.name AS category,
                  COUNT(e.id) AS expenses,
                  COALESCE(SUM(e.amount_paise), 0) AS total_paise
           FROM categories c
           JOIN expenses e ON e.category_id = c.id
           WHERE e.spent_at >= ? AND e.spent_at < ?
           GROUP BY c.id, c.name
           ORDER BY total_paise DESC, c.name""",
        (lo, hi),
    ).fetchall()
    return rows_to_dicts(rows)


def category_stats(conn, month):
    """Count, total and average expense (in paise, 2 decimals) for categories with spend."""
    lo, hi = month_bounds(month)
    rows = conn.execute(
        """SELECT c.name AS category,
                  COUNT(*) AS expenses,
                  SUM(e.amount_paise) AS total_paise,
                  SUM(e.amount_paise) / COUNT(*) AS avg_paise,
                  MAX(e.amount_paise) AS largest_paise
           FROM expenses e
           JOIN categories c ON c.id = e.category_id
           WHERE e.spent_at >= ? AND e.spent_at < ?
           GROUP BY c.id, c.name
           ORDER BY c.name""",
        (lo, hi),
    ).fetchall()
    out = []
    for row in rows:
        item = dict(row)
        item["avg_paise"] = round(item["avg_paise"], 2)
        out.append(item)
    return out


def member_statement(conn, user_id, start, end):
    """One member's claim statement for a date range (both days inclusive)."""
    user = UserRepository(conn).get(user_id)
    lines = ExpenseRepository(conn).for_user_between(user_id, start, end)
    by_category = {}
    for line in lines:
        by_category[line["category"]] = by_category.get(line["category"], 0) + line["amount_paise"]
    return {
        "user": user["name"],
        "from": start.isoformat(),
        "to": end.isoformat(),
        "lines": lines,
        "count": len(lines),
        "total_paise": sum(line["amount_paise"] for line in lines),
        "by_category": by_category,
    }


def top_payees(conn, month, limit=5):
    """Payees that received the most money in a month."""
    lo, hi = month_bounds(month)
    rows = conn.execute(
        """SELECT e.payee, COUNT(*) AS expenses, SUM(e.amount_paise) AS total_paise
           FROM expenses e
           WHERE e.spent_at >= ? AND e.spent_at < ?
           GROUP BY e.payee
           ORDER BY total_paise DESC, e.payee
           LIMIT ?""",
        (lo, hi, limit),
    ).fetchall()
    return rows_to_dicts(rows)


def team_totals(conn, month):
    """Spend per team for a month (teams with no spend are left out)."""
    lo, hi = month_bounds(month)
    rows = conn.execute(
        """SELECT u.team, COUNT(e.id) AS expenses, SUM(e.amount_paise) AS total_paise
           FROM expenses e
           JOIN users u ON u.id = e.user_id
           WHERE e.spent_at >= ? AND e.spent_at < ?
           GROUP BY u.team
           ORDER BY total_paise DESC, u.team""",
        (lo, hi),
    ).fetchall()
    return rows_to_dicts(rows)
