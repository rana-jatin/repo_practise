from flask import Blueprint, current_app, jsonify, request, url_for

from ..auth import get_store, require_auth
from ..catalog import page_count, paginate, search_books
from ..errors import APIError
from ..validation import json_body, read_paging, validate_book
from .serializers import book_json

bp = Blueprint("books", __name__, url_prefix="/api/books")

TRUTHY = {"1", "true", "yes"}


def _book_or_404(book_id):
    book = get_store().get_book(book_id)
    if book is None:
        raise APIError(404, "not_found", f"no book with id {book_id}")
    return book


@bp.get("")
def list_books():
    cfg = current_app.config
    page, per_page = read_paging(request.args, cfg["PAGE_SIZE"], cfg["MAX_PAGE_SIZE"])
    found = search_books(
        get_store().all_books(),
        term=request.args.get("q"),
        tag=request.args.get("tag"),
        available_only=request.args.get("available", "").lower() in TRUTHY,
    )
    return jsonify({
        "items": [book_json(b) for b in paginate(found, page, per_page)],
        "page": page,
        "per_page": per_page,
        "total": len(found),
        "pages": page_count(len(found), per_page),
    })


@bp.get("/<int:book_id>")
def get_book(book_id):
    return jsonify(book_json(_book_or_404(book_id)))


@bp.post("")
@require_auth("librarian")
def create_book():
    fields = validate_book(json_body())
    book = get_store().add_book(fields)
    location = url_for("books.get_book", book_id=book["id"])
    return jsonify(book_json(book)), 201, {"Location": location}


@bp.patch("/<int:book_id>")
@require_auth("librarian")
def update_book(book_id):
    book = _book_or_404(book_id)
    changes = validate_book(json_body(), partial=True)
    on_loan = book["copies"] - book["available"]
    if "copies" in changes and changes["copies"] < on_loan:
        raise APIError(409, "conflict",
                       f"{on_loan} copies are on loan; copies cannot go below that")
    book = get_store().update_book(book_id, changes)
    return jsonify(book_json(book))


@bp.delete("/<int:book_id>")
@require_auth("librarian")
def delete_book(book_id):
    _book_or_404(book_id)
    store = get_store()
    if store.open_loans_for_book(book_id):
        raise APIError(409, "conflict", "book has copies on loan")
    store.delete_book(book_id)
    return "", 204
