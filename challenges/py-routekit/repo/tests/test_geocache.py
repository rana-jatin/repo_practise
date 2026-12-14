from routekit import GeoPoint, GeocodeCache, LRUCache


def fake_geocoder(calls):
    def geocode(address):
        calls.append(address)
        return GeoPoint(28.6 + len(address) / 1000, 77.3)
    return geocode


def test_lru_evicts_oldest_insert():
    cache = LRUCache(2)
    cache.put("a", 1)
    cache.put("b", 2)
    cache.put("c", 3)
    assert "a" not in cache
    assert cache.keys() == ["b", "c"]


def test_lru_get_marks_key_as_recent():
    cache = LRUCache(2)
    cache.put("hub", 1)
    cache.put("flat-101", 2)
    assert cache.get("hub") == 1
    cache.put("flat-202", 3)
    assert "hub" in cache
    assert "flat-101" not in cache


def test_geocode_cache_reuses_normalised_address():
    calls = []
    geo = GeocodeCache(fake_geocoder(calls), capacity=10)
    geo.lookup("B-12, Sector 62, Noida")
    geo.lookup("b-12  sector 62 noida")
    assert geo.api_calls == 1


def test_geocode_cache_keeps_the_hot_address():
    calls = []
    geo = GeocodeCache(fake_geocoder(calls), capacity=3)
    hub = "ZipDrop Hub, Sector 63, Noida"
    geo.lookup(hub)
    for n in range(1, 7):
        geo.lookup(f"Flat {n}, Sector 50, Noida")
        geo.lookup(hub)
    assert geo.api_calls == 7
