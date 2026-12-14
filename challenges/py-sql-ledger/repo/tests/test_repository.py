import sqlite3

import pytest

from ledger import ExpenseRepository, UserRepository
from ledger.repository import NotFound


def test_search_payee_with_apostrophe(conn, seeded):
    hits = ExpenseRepository(conn).search_payee("O'Brien")
    assert [h["id"] for h in hits] == [seeded["obrien"]]
    assert hits[0]["user_name"] == "Rohit Verma"


def test_search_payee_is_case_insensitive(conn, seeded):
    hits = ExpenseRepository(conn).search_payee("uber")
    assert [h["id"] for h in hits] == [seeded["dec_uber"], seeded["uber_pm"], seeded["uber_am"]]


def test_expense_amount_must_be_positive(conn, seeded):
    with pytest.raises(sqlite3.IntegrityError):
        ExpenseRepository(conn).add(seeded["rohit"], seeded["Meals"], "Chai Point", 0, "2026-11-21 10:00")


def test_get_and_delete_expense(conn, seeded):
    repo = ExpenseRepository(conn)
    assert repo.get(seeded["github"])["category"] == "Software"
    repo.delete(seeded["github"])
    with pytest.raises(NotFound):
        repo.get(seeded["github"])


def test_user_lookup_by_email_ignores_case(conn, seeded):
    assert UserRepository(conn).by_email("  Meera@SplitKaro.in ")["name"] == "Meera Nair"
