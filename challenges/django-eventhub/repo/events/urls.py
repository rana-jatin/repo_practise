from django.urls import path

from . import views

urlpatterns = [
    path("events/<slug:slug>/", views.event_detail, name="event-detail"),
    path("events/upcoming/", views.upcoming_events, name="upcoming-events"),
    path("events/<slug:slug>/book/", views.book_event, name="book-event"),
    path("bookings/mine/", views.my_bookings, name="my-bookings"),
    path("bookings/<int:booking_id>/cancel/", views.cancel_booking, name="cancel-booking"),
]
