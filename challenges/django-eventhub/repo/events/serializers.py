def event_to_dict(event):
    return {
        "slug": event.slug,
        "title": event.title,
        "venue": event.venue,
        "starts_at": event.starts_at.isoformat(),
        "capacity": event.capacity,
        "seats_left": event.seats_left(),
    }


def booking_to_dict(booking):
    return {
        "id": booking.id,
        "event": booking.event.slug,
        "seats": booking.seats,
        "cancelled": booking.cancelled,
    }
