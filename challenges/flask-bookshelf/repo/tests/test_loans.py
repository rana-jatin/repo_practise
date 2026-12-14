from conftest import MEMBER_IDS




def test_student_loan_limit(client, auth, borrow):
    for book_id in (1, 2, 3):
        borrow("riya", book_id)
    res = client.post("/api/members/2/loans", json={"book_id": 4}, headers=auth("riya"))
    assert res.status_code == 409
    assert "limit" in res.get_json()["message"]


def test_member_cannot_return_someone_elses_loan(client, auth, borrow):
    loan = borrow("arjun", 10)
    res = client.post(f"/api/members/{MEMBER_IDS['arjun']}/loans/{loan['id']}/return",
                      headers=auth("riya"))
    assert res.status_code == 403
    open_loans = client.get("/api/members/3/loans?status=open", headers=auth("meera")).get_json()
    assert [l["id"] for l in open_loans["items"]] == [loan["id"]]


def test_return_on_due_date_has_no_fine(client, auth, borrow, clock):
    loan = borrow("riya", 5)
    clock.advance(14)
    res = client.post(f"/api/members/2/loans/{loan['id']}/return", headers=auth("riya"))
    assert res.status_code == 200
    assert res.get_json()["returned_on"] == "2026-12-15"
    assert res.get_json()["fine"] == 0


def test_late_return_fine_counts_days_after_due_date(client, auth, borrow, clock):
    loan = borrow("arjun", 6)
    clock.advance(17)  # due 15 Dec, returned 18 Dec
    res = client.post(f"/api/members/3/loans/{loan['id']}/return", headers=auth("arjun"))
    assert res.get_json()["fine"] == 15
    me = client.get("/api/members/me", headers=auth("arjun")).get_json()
    assert me["fines_due"] == 15
