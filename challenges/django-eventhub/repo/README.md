# eventhub

Booking backend for campus tech events (talks, meetups, hackathons). Django, JSON API, SQLite.

## Setup

```bash
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py test -v 2          # run the test suite
python manage.py runserver          # optional: try the API on :8000
```

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/events/upcoming/` | events that have not started, soonest first |
| GET | `/events/<slug>/` | one event, with `seats_left` |
| POST | `/events/<slug>/book/` | form field `seats` (1-10); login required; 201 / 409 when full |
| GET | `/bookings/mine/` | your active bookings |
| POST | `/bookings/<id>/cancel/` | cancel one of your bookings |

## Code map

- `events/models.py` - `Event` (slug, capacity, seat counting) and `Booking`
- `events/views.py` - JSON views
- `events/urls.py` - routes
- `events/forms.py`, `events/decorators.py`, `events/serializers.py` - helpers
