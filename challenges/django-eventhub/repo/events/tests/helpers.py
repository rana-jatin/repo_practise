from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone

from events.models import Event


def make_user(username):
    return get_user_model().objects.create_user(username=username, password=None)


def make_event(title="PyCon Prayagraj", days_from_now=7, capacity=50, organizer=None, **extra):
    organizer = organizer or make_user(f"org-{title[:10]}-{Event.objects.count()}")
    return Event.objects.create(
        title=title,
        starts_at=timezone.now() + timedelta(days=days_from_now),
        capacity=capacity,
        organizer=organizer,
        **extra,
    )
