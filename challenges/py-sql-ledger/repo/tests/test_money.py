from ledger.money import format_rupees, to_paise


def test_format_rupees_uses_indian_grouping():
    assert format_rupees(12345678) == "₹1,23,456.78"
    assert format_rupees(125000) == "₹1,250.00"
    assert format_rupees(5) == "₹0.05"


def test_to_paise_parses_csv_amounts():
    assert to_paise("1,240.50") == 124050
    assert to_paise("₹ 650") == 65000
