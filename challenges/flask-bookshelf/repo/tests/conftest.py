from datetime import date, timedelta

import pytest

from shelfspace import create_app

TOKENS = {
    "meera": "lib-meera-token",      # librarian, member id 1
    "riya": "stu-riya-token",        # student,   member id 2
    "arjun": "stu-arjun-token",      # student,   member id 3
    "kavita": "fac-kavita-token",    # faculty,   member id 4
}
MEMBER_IDS = {"meera": 1, "riya": 2, "arjun": 3, "kavita": 4}


class FakeClock:
    def __init__(self, today):
        self.today = today

    def __call__(self):
        return self.today

    def advance(self, days):
        self.today += timedelta(days=days)


@pytest.fixture
def clock():
    return FakeClock(date(2026, 12, 1))


@pytest.fixture
def app(clock):
    return create_app({"TESTING": True, "SEED_DEMO_DATA": True, "CLOCK": clock})


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def auth():
    def headers(who):
        return {"Authorization": f"Bearer {TOKENS[who]}"}
    return headers


@pytest.fixture
def borrow(client, auth):
    """Borrow ``book_id`` as ``who`` and return the loan JSON."""
    def do(who, book_id):
        res = client.post(f"/api/members/{MEMBER_IDS[who]}/loans",
                          json={"book_id": book_id}, headers=auth(who))
        assert res.status_code == 201, res.get_json()
        return res.get_json()
    return do
