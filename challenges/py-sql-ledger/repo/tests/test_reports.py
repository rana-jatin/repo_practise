from ledger.reports import category_stats, member_statement, monthly_spend_by_category, team_totals, top_payees


def test_monthly_report_lists_every_category(conn, seeded):
    report = monthly_spend_by_category(conn, "2026-11")
    assert [(r["category"], r["expenses"], r["total_paise"]) for r in report] == [
        ("Meals", 2, 378000),
        ("Software", 3, 199901),
        ("Travel", 2, 170000),
        ("Office Supplies", 0, 0),
        ("Training", 0, 0),
    ]


def test_monthly_report_totals_match_ledger(conn, seeded):
    report = monthly_spend_by_category(conn, "2026-11")
    by_name = {r["category"]: r["total_paise"] for r in report}
    assert by_name["Travel"] == 45000 + 125000
    assert by_name["Software"] == 99900 + 50000 + 50001


def test_category_average_keeps_paise_fraction(conn, seeded):
    stats = {s["category"]: s for s in category_stats(conn, "2026-11")}
    software = stats["Software"]
    assert software["expenses"] == 3
    assert software["total_paise"] == 199901
    assert software["avg_paise"] == 66633.67


def test_category_stats_largest_expense(conn, seeded):
    stats = {s["category"]: s for s in category_stats(conn, "2026-11")}
    assert stats["Meals"]["largest_paise"] == 360000
    assert set(stats) == {"Meals", "Software", "Travel"}


def test_statement_includes_last_day_evening(conn, seeded, nov):
    stmt = member_statement(conn, seeded["ananya"], *nov)
    assert [line["payee"] for line in stmt["lines"]] == ["Uber India", "Saravana Bhavan", "Uber India"]
    assert stmt["count"] == 3
    assert stmt["total_paise"] == 188000
    assert stmt["by_category"] == {"Travel": 170000, "Meals": 18000}


def test_top_payees_for_november(conn, seeded):
    top = top_payees(conn, "2026-11", limit=3)
    assert [(t["payee"], t["total_paise"]) for t in top] == [
        ("O'Brien Caterers", 360000),
        ("Uber India", 170000),
        ("JetBrains", 99900),
    ]


def test_team_totals(conn, seeded):
    totals = team_totals(conn, "2026-11")
    assert [(t["team"], t["total_paise"]) for t in totals] == [("sales", 647900), ("engineering", 100001)]
