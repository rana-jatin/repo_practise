from flask import Blueprint, current_app, g, jsonify, request

from ..auth import get_store, is_librarian, require_auth, today
from ..errors import APIError
from ..policy import borrow_blocker, due_date, fine_for
from ..validation import json_body, require_int
from .serializers import loan_json

bp = Blueprint("loans", __name__, url_prefix="/api/members/<int:member_id>/loans")

STATUSES = ("all", "open", "overdue", "returned")


def _ensure_self_or_librarian(member_id):
    me = g.member
    if not is_librarian(me) and me["id"] != member_id:
        raise APIError(403, "forbidden", "you can only manage your own loans")
    member = get_store().get_member(member_id)
    if member is None:
        raise APIError(404, "not_found", f"no member with id {member_id}")
    return member


@bp.get("")
@require_auth()
def list_loans(member_id):
    _ensure_self_or_librarian(member_id)
    status = request.args.get("status", "all")
    if status not in STATUSES:
        raise APIError(400, "bad_request", f"status must be one of {', '.join(STATUSES)}")
    now = today()
    loans = get_store().loans_for_member(member_id)
    if status == "open":
        loans = [l for l in loans if l["returned_on"] is None]
    elif status == "returned":
        loans = [l for l in loans if l["returned_on"] is not None]
    elif status == "overdue":
        loans = [l for l in loans if l["returned_on"] is None and now > l["due_on"]]
    return jsonify({"items": [loan_json(l, now) for l in loans], "total": len(loans)})


@bp.post("")
@require_auth()
def borrow(member_id):
    member = _ensure_self_or_librarian(member_id)
    book_id = require_int(json_body(), "book_id", minimum=1)
    store = get_store()
    book = store.get_book(book_id)
    if book is None:
        raise APIError(404, "not_found", f"no book with id {book_id}")

    cfg = current_app.config
    open_loans = store.open_loans_for_member(member_id)
    reason = borrow_blocker(member, open_loans, cfg["LOAN_LIMITS"], cfg["FINE_BLOCK_AT"])
    if reason:
        raise APIError(409, "cannot_borrow", reason)
    if any(l["book_id"] == book_id for l in open_loans):
        raise APIError(409, "cannot_borrow", "you already have a copy of this book")
    if book["available"] < 1:
        raise APIError(409, "cannot_borrow", "no copies available")

    now = today()
    loan = store.open_loan(book, member, now, due_date(now, member["role"], cfg["LOAN_DAYS"]))
    return jsonify(loan_json(loan, now)), 201


@bp.post("/<int:loan_id>/return")
@require_auth()
def return_loan(member_id, loan_id):
    store = get_store()
    loan = store.get_loan(loan_id)
    if loan is None or loan["member_id"] != member_id:
        raise APIError(404, "not_found", "no such loan for this member")
    if loan["returned_on"] is not None:
        raise APIError(409, "conflict", "loan already returned")

    cfg = current_app.config
    now = today()
    fine = fine_for(loan["due_on"], now, cfg["FINE_PER_DAY"], cfg["MAX_FINE_PER_LOAN"])
    store.close_loan(loan, now, fine)
    return jsonify(loan_json(loan, now))
