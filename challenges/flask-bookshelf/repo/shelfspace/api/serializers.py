from flask import current_app

from ..policy import fine_for


def book_json(book):
    return dict(book)


def member_json(member, open_loans):
    return {
        "id": member["id"],
        "name": member["name"],
        "role": member["role"],
        "fines_due": member["fines_due"],
        "open_loans": len(open_loans),
        "loan_limit": current_app.config["LOAN_LIMITS"].get(member["role"], 0),
    }


def loan_json(loan, today):
    cfg = current_app.config
    body = {
        "id": loan["id"],
        "book_id": loan["book_id"],
        "member_id": loan["member_id"],
        "borrowed_on": loan["borrowed_on"].isoformat(),
        "due_on": loan["due_on"].isoformat(),
        "returned_on": loan["returned_on"].isoformat() if loan["returned_on"] else None,
        "fine": loan["fine"],
    }
    if loan["returned_on"] is None:
        body["overdue"] = today > loan["due_on"]
        body["fine_to_date"] = fine_for(loan["due_on"], today,
                                        cfg["FINE_PER_DAY"], cfg["MAX_FINE_PER_LOAN"])
    return body
