import pytest

from ledger import ExpenseRepository
from ledger.importer import ImportFailed, import_expenses

OFFSITE = [
    {"email": "ananya@splitkaro.in", "category": "Travel", "payee": "Shivneri Bus", "amount": "650", "spent_at": "2026-11-22 07:00"},
    {"email": "rohit@splitkaro.in", "category": "Meals", "payee": "Vaishali", "amount": "1,240.50", "spent_at": "2026-11-22 13:00"},
    {"email": "meera@splitkaro.in", "category": "Meals", "payee": "Chitale Bandhu", "amount": "0", "spent_at": "2026-11-22 17:30"},
    {"email": "rohit@splitkaro.in", "category": "Travel", "payee": "Uber India", "amount": "410", "spent_at": "2026-11-22 22:15"},
]


def test_import_saves_all_rows(conn, seeded):
    rows = [OFFSITE[0], OFFSITE[1], OFFSITE[3]]
    ids = import_expenses(conn, rows)
    repo = ExpenseRepository(conn)
    assert len(ids) == 3
    assert repo.get(ids[1])["amount_paise"] == 124050
    assert repo.count() == 13


def test_failed_import_saves_nothing(conn, seeded):
    repo = ExpenseRepository(conn)
    before = repo.count()
    with pytest.raises(ImportFailed) as err:
        import_expenses(conn, OFFSITE)
    assert err.value.line == 3
    assert repo.count() == before
    assert repo.search_payee("Shivneri") == []
