def test_list_books_first_page(client):
    body = client.get("/api/books?per_page=4").get_json()
    assert body["page"] == 1
    assert body["total"] == 10
    assert [b["id"] for b in body["items"]] == [1, 2, 3, 4]


def test_second_page_of_books(client):
    res = client.get("/api/books?page=2&per_page=4")
    assert res.status_code == 200, res.get_json()
    body = res.get_json()
    assert body["page"] == 2
    assert [b["id"] for b in body["items"]] == [5, 6, 7, 8]



def test_search_matches_words_inside_title(client):
    body = client.get("/api/books?q=concepts").get_json()
    titles = sorted(b["title"] for b in body["items"])
    assert titles == ["Database System Concepts", "Operating System Concepts"]


def test_search_by_title_start(client):
    body = client.get("/api/books?q=Digital").get_json()
    assert [b["title"] for b in body["items"]] == ["Digital Design"]


def test_create_book_returns_201_with_location(client, auth):
    res = client.post("/api/books", headers=auth("meera"), json={
        "title": "Fundamentals of Photonics", "author": "Bahaa E. A. Saleh",
        "copies": 2, "tags": ["ECE", "Optics"]})
    assert res.status_code == 201
    assert res.headers["Location"] == "/api/books/11"
    assert res.get_json()["available"] == 2
    assert res.get_json()["tags"] == ["ece", "optics"]



def test_malformed_json_is_400(client, auth):
    res = client.post("/api/books", headers={**auth("meera"), "Content-Type": "application/json"},
                      data="{not json")
    assert res.status_code == 400
    assert res.get_json()["error"] == "bad_request"


def test_patch_copies_keeps_other_fields(client, auth):
    res = client.patch("/api/books/1", headers=auth("meera"), json={"copies": 6})
    assert res.status_code == 200
    book = client.get("/api/books/1").get_json()
    assert book["copies"] == 6
    assert book["available"] == 6
    assert book["title"] == "Introduction to Algorithms"
    assert book["author"] == "Thomas H. Cormen"
    assert book["year"] == 2022
