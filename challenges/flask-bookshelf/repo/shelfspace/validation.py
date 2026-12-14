from flask import request

from .errors import APIError
from .store import EDITABLE_BOOK_FIELDS


def json_body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError(400, "bad_request", "request body must be a JSON object")
    return data


def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def require_int(data, field, minimum=None):
    value = data.get(field)
    if not _is_int(value) or (minimum is not None and value < minimum):
        raise APIError(422, "validation_failed", f"{field} must be a whole number",
                       {field: "invalid"})
    return value


def validate_book(data, partial=False):
    """Return a cleaned dict of book fields, or raise a 422 APIError."""
    errors, clean = {}, {}

    unknown = sorted(set(data) - set(EDITABLE_BOOK_FIELDS))
    for key in unknown:
        errors[key] = "unknown field"

    for field in ("title", "author"):
        if field in data:
            value = data[field]
            if not isinstance(value, str) or not value.strip():
                errors[field] = "must be a non-empty string"
            else:
                clean[field] = " ".join(value.split())
        elif not partial:
            errors[field] = "is required"

    if "copies" in data:
        value = data["copies"]
        if not _is_int(value) or value < 0:
            errors["copies"] = "must be a whole number >= 0"
        else:
            clean["copies"] = value
    elif not partial:
        errors["copies"] = "is required"

    if "year" in data:
        value = data["year"]
        if value is not None and (not _is_int(value) or not 1450 <= value <= 2100):
            errors["year"] = "must be a year or null"
        else:
            clean["year"] = value

    if "isbn" in data:
        value = data["isbn"]
        digits = value.replace("-", "") if isinstance(value, str) else None
        if value is not None and (digits is None or len(digits) not in (10, 13)
                                  or not digits[:-1].isdigit()):
            errors["isbn"] = "must be an ISBN-10 or ISBN-13"
        else:
            clean["isbn"] = digits

    if "tags" in data:
        value = data["tags"]
        if not isinstance(value, list) or not all(isinstance(t, str) for t in value):
            errors["tags"] = "must be a list of strings"
        else:
            clean["tags"] = sorted({t.strip().lower() for t in value if t.strip()})

    if errors:
        raise APIError(422, "validation_failed", "invalid book", errors)
    if partial and not clean:
        raise APIError(400, "bad_request", "nothing to update")
    return clean


def int_arg(args, name, default):
    """Read an integer query parameter. Returns None when it is not a number."""
    raw = args.get(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except ValueError:
        return None


def read_paging(args, default_size, max_size):
    """Read ?page= and ?per_page= from the query string. Pages start at 1."""
    page = args.get("page", 1)
    per_page = int_arg(args, "per_page", default_size)
    if page is None or page < 1:
        raise APIError(400, "bad_request", "page must be a whole number >= 1")
    if per_page is None or not 1 <= per_page <= max_size:
        raise APIError(400, "bad_request", f"per_page must be between 1 and {max_size}")
    return page, per_page
