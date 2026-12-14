# routekit

Routing and lookup algorithms behind the ZipDrop quick-commerce delivery app:
rider routing, geocoding cache, delivery slots, customer time windows and
address autocomplete.

## Setup

```bash
python -m pip install pytest
python -m pytest -q
```

## Layout

| Module | What it does |
|---|---|
| `routekit/models.py` | GeoPoint, TimeWindow, DeliverySlot, Rider; HH:MM helpers |
| `routekit/graph.py` | `RoadGraph` and Dijkstra `shortest_path` for rider routes |
| `routekit/geocache.py` | `LRUCache` and `GeocodeCache` in front of the paid geocoding API |
| `routekit/slots.py` | Binary search over a day's sorted delivery slots, booking |
| `routekit/windows.py` | Merging customer availability windows |
| `routekit/autocomplete.py` | `AddressTrie` for address autocomplete |
| `routekit/riders.py` | Nearest available riders with a heap |
| `routekit/geo.py` | Haversine distance and travel-time estimate |

Times are minutes since midnight; windows and slots are half-open `[start, end)`.
Distances are kilometres.
