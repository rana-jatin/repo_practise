"""Bulk import of expenses from a parsed CSV (list of dicts).

Expected columns: email, category, payee, amount (rupees), spent_at ('YYYY-MM-DD HH:MM'), note.
An import is all-or-nothing: if any row is rejected, no row from that file is saved.
"""
import sqlite3

from .money import MoneyError, to_paise
from .repository import CategoryRepository, ExpenseRepository, UserRepository

REQUIRED = ("email", "category", "payee", "amount", "spent_at")


class ImportFailed(Exception):
    def __init__(self, line, reason):
        super().__init__(f"row {line}: {reason}")
        self.line = line
        self.reason = reason


def _resolve(row, line, users, categories):
    missing = [k for k in REQUIRED if not str(row.get(k, "")).strip()]
    if missing:
        raise ImportFailed(line, "missing " + ", ".join(missing))
    user = users.by_email(row["email"])
    if user is None:
        raise ImportFailed(line, f"unknown member {row['email']}")
    category_id = categories.id_for(row["category"])
    if category_id is None:
        raise ImportFailed(line, f"unknown category {row['category']}")
    try:
        amount = to_paise(row["amount"])
    except MoneyError as exc:
        raise ImportFailed(line, str(exc)) from exc
    return user["id"], category_id, amount


def import_expenses(conn, rows):
    """Insert every row and return the new expense ids, or raise ImportFailed."""
    users = UserRepository(conn)
    categories = CategoryRepository(conn)
    expenses = ExpenseRepository(conn)
    new_ids = []
    for line, row in enumerate(rows, start=1):
        user_id, category_id, amount = _resolve(row, line, users, categories)
        try:
            new_ids.append(
                expenses.add(user_id, category_id, row["payee"], amount,
                             row["spent_at"], row.get("note", ""))
            )
        except sqlite3.IntegrityError as exc:
            raise ImportFailed(line, str(exc)) from exc
    conn.commit()
    return new_ids
