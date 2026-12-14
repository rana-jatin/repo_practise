from django.test import TestCase
from django.urls import reverse

from events.models import Booking

from .helpers import make_event, make_user


class UpcomingEventsTests(TestCase):
    def test_upcoming_route_resolves(self):
        response = self.client.get("/events/upcoming/")
        self.assertEqual(response.status_code, 200)

    def test_upcoming_lists_only_future_events(self):
        make_event("Past Hackathon", days_from_now=-3)
        make_event("Future Hackathon", days_from_now=3)
        response = self.client.get("/events/upcoming/")
        self.assertEqual(response.status_code, 200)
        titles = [e["title"] for e in response.json()["events"]]
        self.assertEqual(titles, ["Future Hackathon"])

    def test_event_detail(self):
        event = make_event("Rust Meetup")
        response = self.client.get(reverse("event-detail", args=[event.slug]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["title"], "Rust Meetup")


class BookingTests(TestCase):
    def setUp(self):
        self.user = make_user("ravi")
        self.client.force_login(self.user)

    def test_login_required_to_book(self):
        event = make_event()
        self.client.logout()
        response = self.client.post(reverse("book-event", args=[event.slug]), {"seats": 1})
        self.assertEqual(response.status_code, 401)

    def test_first_booking_succeeds(self):
        event = make_event(capacity=5)
        response = self.client.post(reverse("book-event", args=[event.slug]), {"seats": 2})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(event.bookings.count(), 1)

    def test_cannot_book_more_than_capacity(self):
        event = make_event(capacity=3)
        Booking.objects.create(event=event, user=make_user("meera"), seats=2)
        response = self.client.post(reverse("book-event", args=[event.slug]), {"seats": 2})
        self.assertEqual(response.status_code, 409)

    def test_cannot_cancel_someone_elses_booking(self):
        event = make_event()
        other = Booking.objects.create(event=event, user=make_user("meera"), seats=1)
        response = self.client.post(reverse("cancel-booking", args=[other.id]))
        self.assertEqual(response.status_code, 404)
        other.refresh_from_db()
        self.assertFalse(other.cancelled)

    def test_cancel_own_booking(self):
        event = make_event()
        mine = Booking.objects.create(event=event, user=self.user, seats=1)
        response = self.client.post(reverse("cancel-booking", args=[mine.id]))
        self.assertEqual(response.status_code, 200)
        mine.refresh_from_db()
        self.assertTrue(mine.cancelled)
