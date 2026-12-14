from django.db import transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_GET, require_POST

from .decorators import api_login_required
from .forms import BookingForm
from .models import Booking, Event
from .serializers import booking_to_dict, event_to_dict


@require_GET
def upcoming_events(request):
    """Events that have not started yet, soonest first."""
    events = Event.objects.filter(starts_at__lt=timezone.now()).order_by("starts_at")
    return JsonResponse({"events": [event_to_dict(e) for e in events]})


@require_GET
def event_detail(request, slug):
    event = get_object_or_404(Event, slug=slug)
    return JsonResponse(event_to_dict(event))


@require_POST
@api_login_required
def book_event(request, slug):
    form = BookingForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"errors": form.errors}, status=400)
    seats = form.cleaned_data["seats"]
    with transaction.atomic():
        event = get_object_or_404(Event.objects.select_for_update(), slug=slug)
        if event.starts_at <= timezone.now():
            return JsonResponse({"error": "event already started"}, status=400)
        if seats > event.seats_left():
            return JsonResponse({"error": "not enough seats left"}, status=409)
        booking = Booking.objects.create(event=event, user=request.user, seats=seats)
    return JsonResponse(booking_to_dict(booking), status=201)


@require_POST
@api_login_required
def cancel_booking(request, booking_id):
    booking = get_object_or_404(Booking, pk=booking_id)
    booking.cancelled = True
    booking.save(update_fields=["cancelled"])
    return JsonResponse(booking_to_dict(booking))


@require_GET
@api_login_required
def my_bookings(request):
    bookings = request.user.bookings.filter(cancelled=False).select_related("event")
    return JsonResponse({"bookings": [booking_to_dict(b) for b in bookings]})
