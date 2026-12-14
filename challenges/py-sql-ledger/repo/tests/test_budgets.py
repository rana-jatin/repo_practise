from ledger import BudgetRepository
from ledger.budgets import budget_alerts, budget_usage


def test_budget_alerts_for_november(conn, seeded):
    budgets = BudgetRepository(conn)
    budgets.set(seeded["Travel"], "2026-11", 200000)
    budgets.set(seeded["Meals"], "2026-11", 300000)
    budgets.set(seeded["Software"], "2026-11", 500000)
    alerts = budget_alerts(conn, "2026-11")
    assert [(a["category"], a["used_pct"], a["level"]) for a in alerts] == [
        ("Meals", 126.0, "over"),
        ("Travel", 85.0, "warning"),
    ]


def test_setting_budget_twice_updates_it(conn, seeded):
    budgets = BudgetRepository(conn)
    budgets.set(seeded["Training"], "2026-11", 100000)
    budgets.set(seeded["Training"], "2026-11", 250000)
    usage = budget_usage(conn, "2026-11")
    assert [(u["category"], u["limit_paise"], u["spent_paise"]) for u in usage] == [("Training", 250000, 0)]
