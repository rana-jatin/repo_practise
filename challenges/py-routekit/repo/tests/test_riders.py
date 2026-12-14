from routekit import GeoPoint, nearest_riders
from routekit.geo import haversine_km, travel_minutes


def test_haversine_known_distance():
    connaught_place = GeoPoint(28.6315, 77.2167)
    india_gate = GeoPoint(28.6129, 77.2295)
    assert 2.3 < haversine_km(connaught_place, india_gate) < 2.5


def test_nearest_riders_skips_busy_and_offline(riders):
    pickup = GeoPoint(28.6270, 77.3790)
    picked = [r.rider_id for r, _ in nearest_riders(riders, pickup, k=2)]
    assert picked == ["R1", "R5"]


def test_travel_minutes_rounds_up():
    assert travel_minutes(3.1, 18) == 11
