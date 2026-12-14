import pytest

from routekit import NoRouteError, shortest_path


def test_route_takes_shortest_distance(noida):
    route = shortest_path(noida, "Hub Sec 63", "Sector 50")
    assert route.distance_km == 5.0


def test_route_stops_avoid_the_detour(noida):
    route = shortest_path(noida, "Hub Sec 63", "Sector 50")
    assert route.stops == ["Hub Sec 63", "Sector 62", "Sector 52", "Sector 50"]


def test_route_to_a_direct_neighbour(noida):
    route = shortest_path(noida, "Hub Sec 63", "Sector 62")
    assert route.stops == ["Hub Sec 63", "Sector 62"]
    assert route.hops == 1


def test_unknown_location_raises(noida):
    with pytest.raises(NoRouteError):
        shortest_path(noida, "Hub Sec 63", "Greater Noida West")
