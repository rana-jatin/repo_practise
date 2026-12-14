"""Data access layer. Raw SQL only; callers own the transaction (commit/rollback)."""
from .db import rows_to_dicts
from .periods import stamp

EXPENSE_COLUMNS = """
    e.id, e.user_id, u.name AS user_name, e.category_id, c.name AS category,
    e.payee, e.amount_paise, e.spent_at, e.note
"""


class NotFound(LookupError):
    pass


class UserRepository:
    def __init__(self, conn):
        self.conn = conn

    def add(self, name, email, team="general"):
        cur = self.conn.execute(
            "INSERT INTO users (name, email, team) VALUES (?, ?, ?)",
            (name, email.strip().lower(), team),
        )
        return cur.lastrowid

    def get(self, user_id):
        row = self.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            raise NotFound(f"user {user_id}")
        return dict(row)

    def by_email(self, email):
        row = self.conn.execute(
            "SELECT * FROM users WHERE email = ?", (email.strip().lower(),)
        ).fetchone()
        return dict(row) if row else None

    def deactivate(self, user_id):
        self.conn.execute("UPDATE users SET active = 0 WHERE id = ?", (user_id,))

    def team_members(self, team):
        rows = self.conn.execute(
            "SELECT * FROM users WHERE team = ? AND active = 1 ORDER BY name", (team,)
        ).fetchall()
        return rows_to_dicts(rows)


class CategoryRepository:
    def __init__(self, conn):
        self.conn = conn

    def add(self, name, gl_code=None):
        cur = self.conn.execute(
            "INSERT INTO categories (name, gl_code) VALUES (?, ?)", (name, gl_code)
        )
        return cur.lastrowid

    def id_for(self, name):
        row = self.conn.execute(
            "SELECT id FROM categories WHERE name = ? COLLATE NOCASE", (name.strip(),)
        ).fetchone()
        return row["id"] if row else None

    def all(self):
        return rows_to_dicts(self.conn.execute("SELECT * FROM categories ORDER BY name"))


class ExpenseRepository:
    def __init__(self, conn):
        self.conn = conn

    def add(self, user_id, category_id, payee, amount_paise, spent_at, note=""):
        cur = self.conn.execute(
            """INSERT INTO expenses (user_id, category_id, payee, amount_paise, spent_at, note)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (user_id, category_id, payee.strip(), amount_paise, stamp(spent_at), note),
        )
        return cur.lastrowid

    def get(self, expense_id):
        row = self.conn.execute(
            f"""SELECT {EXPENSE_COLUMNS}
                FROM expenses e
                JOIN users u ON u.id = e.user_id
                JOIN categories c ON c.id = e.category_id
                WHERE e.id = ?""",
            (expense_id,),
        ).fetchone()
        if row is None:
            raise NotFound(f"expense {expense_id}")
        return dict(row)

    def delete(self, expense_id):
        cur = self.conn.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
        if cur.rowcount == 0:
            raise NotFound(f"expense {expense_id}")

    def count(self):
        return self.conn.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]

    def for_user_between(self, user_id, start, end):
        """Expenses of one user from start to end, both calendar days inclusive."""
        if end < start:
            raise ValueError("end date is before start date")
        rows = self.conn.execute(
            f"""SELECT {EXPENSE_COLUMNS}
                FROM expenses e
                JOIN users u ON u.id = e.user_id
                JOIN categories c ON c.id = e.category_id
                WHERE e.user_id = ? AND e.spent_at BETWEEN ? AND ?
                ORDER BY e.spent_at, e.id""",
            (user_id, start.isoformat(), end.isoformat()),
        ).fetchall()
        return rows_to_dicts(rows)

    def search_payee(self, term, limit=50):
        """Case-insensitive 'contains' search on payee, newest first."""
        term = term.strip()
        if not term:
            return []
        rows = self.conn.execute(
            f"""SELECT {EXPENSE_COLUMNS}
                FROM expenses e
                JOIN users u ON u.id = e.user_id
                JOIN categories c ON c.id = e.category_id
                WHERE e.payee LIKE '%{term}%'
                ORDER BY e.spent_at DESC, e.id DESC
                LIMIT ?""",
            (limit,),
        ).fetchall()
        return rows_to_dicts(rows)


class BudgetRepository:
    def __init__(self, conn):
        self.conn = conn

    def set(self, category_id, month, limit_paise):
        self.conn.execute(
            """INSERT INTO budgets (category_id, month, limit_paise) VALUES (?, ?, ?)
               ON CONFLICT (category_id, month) DO UPDATE SET limit_paise = excluded.limit_paise""",
            (category_id, month, limit_paise),
        )

    def for_month(self, month):
        rows = self.conn.execute(
            """SELECT b.category_id, c.name AS category, b.limit_paise
               FROM budgets b JOIN categories c ON c.id = b.category_id
               WHERE b.month = ? ORDER BY c.name""",
            (month,),
        ).fetchall()
        return rows_to_dicts(rows)
