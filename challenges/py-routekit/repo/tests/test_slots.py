import pytest

from routekit import find_slot, next_open_slot
from routekit.models import parse_hhmm
from routekit.slots import book_slot, build_day


@pytest.fixture
def day():
    return build_day(parse_hhmm("09:00"), parse_hhmm("22:00"))


def test_build_day_makes_hourly_slots(day):
    assert len(day) == 13
    assert day[0].start == parse_hhmm("09:00")
    assert day[-1].end == parse_hhmm("22:00")


def test_find_slot_in_the_middle_of_the_day(day):
    assert find_slot(day, parse_hhmm("15:00")) == 6


def test_find_slot_for_last_slot_of_the_day(day):
    assert find_slot(day, parse_hhmm("21:00")) == 12


def test_book_last_slot_of_the_day(day):
    slot = book_slot(day, parse_hhmm("21:00"))
    assert slot.slot_id == "S2100"
    assert slot.booked == 1


def test_next_open_slot_skips_full_slots(day):
    day[2].booked = day[2].capacity
    slot = next_open_slot(day, parse_hhmm("10:30"))
    assert slot.slot_id == "S1200"
