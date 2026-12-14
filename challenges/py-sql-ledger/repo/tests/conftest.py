from datetime import date

import pytest

from ledger import CategoryRepository, ExpenseRepository, UserRepository, connect, init_schema


@pytest.fixture
def conn():
    db = init_schema(connect(":memory:"))
    yield db
    db.close()


@pytest.fixture
def seeded(conn):
    """A small SplitKaro team: three members, five categories, Oct-Dec 2026 expenses."""
    users = UserRepository(conn)
    cats = CategoryRepository(conn)
    exp = ExpenseRepository(conn)

    ids = {
        "ananya": users.add("Ananya Iyer", "ananya@splitkaro.in", "sales"),
        "rohit": users.add("Rohit Verma", "rohit@splitkaro.in", "sales"),
        "meera": users.add("Meera Nair", "meera@splitkaro.in", "engineering"),
    }
    for name, code in [("Travel", "6100"), ("Meals", "6200"), ("Software", "6300"),
                       ("Office Supplies", "6400"), ("Training", "6500")]:
        ids[name] = cats.add(name, code)

    rows = [
        # key,      user,     category,          payee,              paise,  spent_at
        ("oct_ola", "ananya", "Travel", "Ola Cabs", 30000, "2026-10-31 23:40"),
        ("oct_staples", "meera", "Office Supplies", "Staples", 2500, "2026-10-28 16:00"),
        ("uber_am", "ananya", "Travel", "Uber India", 45000, "2026-11-03 09:15"),
        ("jetbrains", "rohit", "Software", "JetBrains", 99900, "2026-11-05 10:00"),
        ("github", "meera", "Software", "GitHub", 50000, "2026-11-08 11:00"),
        ("saravana", "ananya", "Meals", "Saravana Bhavan", 18000, "2026-11-12 13:30"),
        ("figma", "meera", "Software", "Figma", 50001, "2026-11-18 18:20"),
        ("obrien", "rohit", "Meals", "O'Brien Caterers", 360000, "2026-11-20 12:00"),
        ("uber_pm", "ananya", "Travel", "Uber India", 125000, "2026-11-30 21:10"),
        ("dec_uber", "rohit", "Travel", "Uber India", 22000, "2026-12-01 00:05"),
    ]
    for key, who, cat, payee, paise, when in rows:
        ids[key] = exp.add(ids[who], ids[cat], payee, paise, when)
    conn.commit()
    return ids


@pytest.fixture
def nov():
    return date(2026, 11, 1), date(2026, 11, 30)
