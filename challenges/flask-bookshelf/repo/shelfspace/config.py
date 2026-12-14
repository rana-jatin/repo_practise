from datetime import date


class DefaultConfig:
    SEED_DEMO_DATA = False

    # Anything that needs "today" calls CLOCK() so tests can pin the date.
    CLOCK = date.today

    PAGE_SIZE = 10
    MAX_PAGE_SIZE = 50

    # Loan rules per member role.
    LOAN_DAYS = {"student": 14, "faculty": 30, "librarian": 30}
    LOAN_LIMITS = {"student": 3, "faculty": 6, "librarian": 6}

    # Fines in whole rupees.
    FINE_PER_DAY = 5
    MAX_FINE_PER_LOAN = 200
    FINE_BLOCK_AT = 100
