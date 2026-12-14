"""Searching and paging the catalogue."""
import math


def normalise(text):
    return " ".join((text or "").lower().split())


def matches(book, term):
    term = normalise(term)
    if not term:
        return True
    if term.replace("-", "") == (book.get("isbn") or ""):
        return True
    if term in book["tags"]:
        return True
    fields = (normalise(book["title"]), normalise(book["author"]))
    return any(field.startswith(term) for field in fields)


def search_books(books, term=None, tag=None, available_only=False):
    found = []
    for book in books:
        if available_only and book["available"] < 1:
            continue
        if tag and tag.strip().lower() not in book["tags"]:
            continue
        if term and not matches(book, term):
            continue
        found.append(book)
    return found


def paginate(items, page, per_page):
    start = (page - 1) * per_page
    return items[start:start + per_page]


def page_count(total, per_page):
    return max(1, math.ceil(total / per_page))
