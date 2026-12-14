import pytest

from routekit import GeoPoint, RoadGraph, Rider


@pytest.fixture
def noida():
    """A slice of the Noida road network around the Sector 63 dark store (km)."""
    g = RoadGraph()
    g.add_road("Hub Sec 63", "Sector 18", 3.0)
    g.add_road("Hub Sec 63", "Sector 62", 2.0)
    g.add_road("Sector 18", "Sector 50", 6.0)
    g.add_road("Sector 62", "Sector 52", 1.0)
    g.add_road("Sector 52", "Sector 50", 2.0)
    g.add_road("Sector 18", "Botanical Garden", 2.5)
    return g


@pytest.fixture
def riders():
    return [
        Rider("R1", "Aman", GeoPoint(28.6280, 77.3720)),
        Rider("R2", "Bhavna", GeoPoint(28.6100, 77.3600)),
        Rider("R3", "Chirag", GeoPoint(28.6275, 77.3800), available=False),
        Rider("R4", "Divya", GeoPoint(28.6300, 77.3750), active_orders=["O1", "O2"]),
        Rider("R5", "Esha", GeoPoint(28.6200, 77.3650)),
    ]
