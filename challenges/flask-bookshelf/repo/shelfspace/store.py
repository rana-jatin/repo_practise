"""In-memory storage. One Store per app instance."""
import itertools

EDITABLE_BOOK_FIELDS = ("title", "author", "isbn", "year", "tags", "copies")


class Store:
    def __init__(self):
        self.books = {}
        self.members = {}
        self.loans = {}
        self._tokens = {}
        self._book_ids = itertools.count(1)
        self._member_ids = itertools.count(1)
        self._loan_ids = itertools.count(1)

    # ---- books -------------------------------------------------------
    def add_book(self, fields):
        book_id = next(self._book_ids)
        book = {
            "id": book_id,
            "title": fields["title"],
            "author": fields["author"],
            "isbn": fields.get("isbn"),
            "year": fields.get("year"),
            "tags": list(fields.get("tags") or []),
            "copies": fields["copies"],
            "available": fields["copies"],
        }
        self.books[book_id] = book
        return book

    def get_book(self, book_id):
        return self.books.get(book_id)

    def all_books(self):
        return sorted(self.books.values(), key=lambda b: b["id"])

    def update_book(self, book_id, changes):
        book = self.books[book_id]
        on_loan = book["copies"] - book["available"]
        book.update({f: changes.get(f) for f in EDITABLE_BOOK_FIELDS})
        if "copies" in changes:
            book["available"] = book["copies"] - on_loan
        return book

    def delete_book(self, book_id):
        del self.books[book_id]

    # ---- members -----------------------------------------------------
    def add_member(self, name, role, token, email=None):
        member_id = next(self._member_ids)
        member = {
            "id": member_id,
            "name": name,
            "email": email,
            "role": role,
            "fines_due": 0,
        }
        self.members[member_id] = member
        self._tokens[token] = member_id
        return member

    def get_member(self, member_id):
        return self.members.get(member_id)

    def member_by_token(self, token):
        member_id = self._tokens.get(token)
        if member_id is None:
            return None
        return self.members.get(member_id)

    # ---- loans -------------------------------------------------------
    def open_loan(self, book, member, borrowed_on, due_on):
        loan_id = next(self._loan_ids)
        loan = {
            "id": loan_id,
            "book_id": book["id"],
            "member_id": member["id"],
            "borrowed_on": borrowed_on,
            "due_on": due_on,
            "returned_on": None,
            "fine": 0,
        }
        self.loans[loan_id] = loan
        book["available"] -= 1
        return loan

    def close_loan(self, loan, returned_on, fine):
        loan["returned_on"] = returned_on
        loan["fine"] = fine
        book = self.books.get(loan["book_id"])
        if book is not None:
            book["available"] += 1
        self.members[loan["member_id"]]["fines_due"] += fine
        return loan

    def get_loan(self, loan_id):
        return self.loans.get(loan_id)

    def loans_for_member(self, member_id):
        return [l for l in sorted(self.loans.values(), key=lambda l: l["id"])
                if l["member_id"] == member_id]

    def open_loans_for_member(self, member_id):
        return [l for l in self.loans_for_member(member_id) if l["returned_on"] is None]

    def open_loans_for_book(self, book_id):
        return [l for l in self.loans.values()
                if l["book_id"] == book_id and l["returned_on"] is None]
