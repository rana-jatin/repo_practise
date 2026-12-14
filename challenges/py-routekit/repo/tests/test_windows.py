from routekit import TimeWindow, merge_windows
from routekit.windows import fits

W = TimeWindow.from_text


def test_merge_overlapping_unsorted_windows():
    merged = merge_windows([W("14:00", "16:00"), W("09:00", "11:00"), W("10:30", "12:00")])
    assert [w.label() for w in merged] == ["09:00-12:00", "14:00-16:00"]


def test_merge_touching_windows():
    merged = merge_windows([W("09:00", "10:00"), W("10:00", "11:00")])
    assert [w.label() for w in merged] == ["09:00-11:00"]


def test_order_fits_across_back_to_back_windows():
    customer = [W("09:00", "10:00"), W("10:00", "11:00")]
    assert fits(W("09:30", "10:30"), customer)
