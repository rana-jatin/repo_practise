from functools import wraps

from flask import current_app, g, request

from .errors import APIError


def get_store():
    return current_app.extensions["shelfspace.store"]


def today():
    return current_app.config["CLOCK"]()


def require_auth(*roles):
    """Require a valid ``Authorization: Bearer <token>`` header.

    With roles given, the member's role must be one of them. The member is
    stored on ``g.member`` for the view.
    """

    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            header = request.headers.get("Authorization", "")
            scheme, _, token = header.partition(" ")
            token = token.strip()
            if scheme.lower() != "bearer" or not token:
                raise APIError(401, "unauthorized", "missing or malformed bearer token")
            member = get_store().member_by_token(token)
            if member is None:
                raise APIError(401, "unauthorized", "unknown token")
            if roles and member["role"] not in roles:
                raise APIError(403, "forbidden", "your role cannot do this")
            g.member = member
            return view(*args, **kwargs)

        return wrapper

    return decorator


def is_librarian(member):
    return member["role"] == "librarian"
