from flask import Blueprint, g, jsonify

from ..auth import get_store, require_auth
from ..errors import APIError
from ..validation import json_body, require_int
from .serializers import member_json

bp = Blueprint("members", __name__, url_prefix="/api/members")


@bp.get("/me")
@require_auth()
def me():
    store = get_store()
    return jsonify(member_json(g.member, store.open_loans_for_member(g.member["id"])))


@bp.get("/<int:member_id>")
@require_auth("librarian")
def get_member(member_id):
    store = get_store()
    member = store.get_member(member_id)
    if member is None:
        raise APIError(404, "not_found", f"no member with id {member_id}")
    return jsonify(member_json(member, store.open_loans_for_member(member_id)))


@bp.post("/<int:member_id>/fines/pay")
@require_auth("librarian")
def pay_fine(member_id):
    store = get_store()
    member = store.get_member(member_id)
    if member is None:
        raise APIError(404, "not_found", f"no member with id {member_id}")
    amount = require_int(json_body(), "amount", minimum=1)
    if amount > member["fines_due"]:
        raise APIError(422, "validation_failed",
                       f"amount is more than the Rs {member['fines_due']} due",
                       {"amount": "too large"})
    member["fines_due"] -= amount
    return jsonify(member_json(member, store.open_loans_for_member(member_id)))
