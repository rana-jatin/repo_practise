# ShelfSpace

JSON API behind the campus central library's lending desk and the ShelfSpace
mobile app: catalogue search, borrowing and returns, member limits and overdue fines.

## Setup

```bash
python -m pip install flask pytest
python -m pytest -q
```

## Layout

| Path | What it does |
|---|---|
| `shelfspace/__init__.py` | `create_app(config)` app factory: config, store, blueprints, error handlers |
| `shelfspace/config.py` | Defaults: page sizes, loan days and limits per role, fine rules, `CLOCK` |
| `shelfspace/store.py` | In-memory store for books, members, loans and tokens (one per app) |
| `shelfspace/auth.py` | `require_auth(*roles)` bearer-token decorator, `today()` |
| `shelfspace/validation.py` | JSON body, book field and query-string validation |
| `shelfspace/catalog.py` | Search, filtering and pagination of books |
| `shelfspace/policy.py` | Due dates, borrow limits and fines |
| `shelfspace/errors.py` | `APIError` and JSON error handlers |
| `shelfspace/seed.py` | Demo books and members (librarian, students, faculty) |
| `shelfspace/api/` | Blueprints: `books`, `loans` (under `/api/members/<id>/loans`), `members` |

## Endpoints

- `GET /api/books?q=&tag=&available=1&page=&per_page=` (public). Pages start at 1.
- `GET /api/books/<id>`, `POST /api/books`, `PATCH /api/books/<id>`, `DELETE /api/books/<id>` (writes: librarian only)
- `GET|POST /api/members/<id>/loans`, `POST /api/members/<id>/loans/<loan_id>/return` (the member themself, or a librarian)
- `GET /api/members/me`, `GET /api/members/<id>`, `POST /api/members/<id>/fines/pay`

Auth: `Authorization: Bearer <token>`. Errors are JSON: `{"error": "...", "message": "..."}`.

## Lending rules

Students borrow up to 3 books for 14 days, faculty up to 6 for 30 days. A book
returned on or before its due date has no fine; after that it is Rs 5 for each
day past the due date, capped at Rs 200 per loan. Members with Rs 100 or more
in unpaid fines cannot borrow.

Code never reads the wall clock directly: "today" comes from `app.config["CLOCK"]()`,
so tests pin the date.
