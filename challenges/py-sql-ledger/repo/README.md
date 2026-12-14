# ledger

Reporting backend for **SplitKaro for Teams**: members log team expenses, finance pulls
monthly reports, member statements, budget alerts and bulk CSV imports.
Python standard library only (`sqlite3`), raw SQL, no ORM.

## Setup

```bash
python -m pip install pytest
python -m pytest -q
```

Tests build a fresh in-memory SQLite database per test (`tests/conftest.py`) and seed a
small team with October to December 2026 expenses.

## Layout

| File | What it does |
|---|---|
| `ledger/schema.sql` | Tables: users, categories, expenses, budgets |
| `ledger/db.py` | Connection setup (row factory, foreign keys) and schema loading |
| `ledger/repository.py` | Users, categories, expenses, budgets: inserts, lookups, statement rows, payee search |
| `ledger/reports.py` | Monthly spend per category, category stats, member statements, top payees, team totals |
| `ledger/budgets.py` | Budget usage and alerts |
| `ledger/importer.py` | All-or-nothing CSV import |
| `ledger/money.py` | Rupees to paise and back (Indian digit grouping) |
| `ledger/periods.py` | Month and day range helpers |

## Conventions

- Money is stored as **integer paise** (`125000` = ₹1,250.00). Averages may be fractional paise.
- `spent_at` is local time stored as text `'YYYY-MM-DD HH:MM'`.
- Date ranges given to functions are calendar days, both ends inclusive.
- Repository methods don't commit; the caller owns the transaction.
