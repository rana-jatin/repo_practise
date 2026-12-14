from routekit import AddressTrie


def make_trie():
    t = AddressTrie()
    t.insert("Sector 18", 40)
    t.insert("Sector 18 Market Road", 25)
    t.insert("Sector 62 Block C", 10)
    t.insert("Sunny Valley Apartments", 5)
    return t


def test_suggest_orders_by_popularity():
    t = AddressTrie()
    t.insert("Gaur City 2", 3)
    t.insert("Gaur City 1", 9)
    t.insert("Gardenia Glory", 3)
    assert t.suggest("ga") == ["Gaur City 1", "Gardenia Glory", "Gaur City 2"]


def test_lookup_ignores_case_and_spaces():
    t = make_trie()
    assert "sector  62 block c" in t
    assert t.suggest("SUNNY") == ["Sunny Valley Apartments"]


def test_suggest_includes_longer_addresses():
    t = make_trie()
    assert t.suggest("Sector 1") == ["Sector 18", "Sector 18 Market Road"]


def test_count_with_prefix_counts_every_match():
    t = make_trie()
    assert t.count_with_prefix("sec") == 3
