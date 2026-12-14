"""Lending rules: due dates, limits and fines."""
from datetime import timedelta


def due_date(borrowed_on, role, loan_days):
    return borrowed_on + timedelta(days=loan_days.get(role, 14))


def overdue_days(due_on, on):
    """Whole days a book is late when handed in on ``on``."""
    if on < due_on:
        return 0
    return (on - due_on).days + 1


def fine_for(due_on, on, per_day, cap):
    return min(overdue_days(due_on, on) * per_day, cap)


def borrow_blocker(member, open_loans, limits, block_at):
    """Return a reason string if the member may not borrow, else None."""
    limit = limits.get(member["role"], 0)
    if len(open_loans) >= limit:
        return f"loan limit of {limit} books reached"
    if member["fines_due"] >= block_at:
        return f"unpaid fines of Rs {member['fines_due']} must be cleared first"
    return None
