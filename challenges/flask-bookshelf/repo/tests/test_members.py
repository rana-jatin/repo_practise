def test_students_cannot_list_other_members_loans(client, auth):
    res = client.get("/api/members/3/loans", headers=auth("riya"))
    assert res.status_code == 403
