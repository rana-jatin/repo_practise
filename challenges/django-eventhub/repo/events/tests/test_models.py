from django.test import TestCase

from events.models import Booking

from .helpers import make_event, make_user


class EventModelTests(TestCase):
    def test_slug_is_generated_from_title(self):
        event = make_event("Django Girls Workshop")
        self.assertEqual(event.slug, "django-girls-workshop")

    def test_two_events_can_share_a_title(self):
        first = make_event("Monthly Meetup")
        second = make_event("Monthly Meetup")
        self.assertNotEqual(first.slug, second.slug)

    def test_seats_left_counts_active_bookings(self):
        event = make_event(capacity=10)
        user = make_user("asha")
        Booking.objects.create(event=event, user=user, seats=3)
        Booking.objects.create(event=event, user=user, seats=2, cancelled=True)
        self.assertEqual(event.seats_left(), 7)

    def test_seats_left_with_no_bookings(self):
        event = make_event(capacity=10)
        self.assertEqual(event.seats_left(), 10)
