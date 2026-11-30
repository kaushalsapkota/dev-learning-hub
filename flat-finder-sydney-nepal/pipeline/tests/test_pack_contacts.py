"""pack.py keeps every fact (distances, kind, OSM link, research log) while shrinking the file;
contacts.py keeps only well-formed phones, websites and emails."""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
import contacts  # noqa: E402
import pack  # noqa: E402


def test_pack_round_trip():
    d = {"homes": [
        {"id": "hw123", "osm": "way/123", "kind": "Apartment building", "near": {"train": {"m": 680, "name": "Wynyard"}, "park": {"m": 90}}},
        {"id": "hn7", "osm": "node/7", "kind": "Housing area", "near": {"school": {"m": 300}}},
        {"id": "x1", "osm": "relation/9", "kind": "Apartment building", "near": {}},
    ], "events": [{"sid": "hw123", "step": "Indexed"}]}
    out, events = pack.pack_data("test", d)
    assert out["pack"] == 1 and events == [{"sid": "hw123", "step": "Indexed"}] and "events" not in out
    assert out["events_file"] == "data/test-events.json"
    K, HK = out["near_kinds"], out["home_kinds"]
    h0, h1, h2 = out["homes"]
    # distances survive in near_kinds order, -1 where there is none; names are not repeated per building
    near0 = {K[i]: m for i, m in enumerate(h0["nd"]) if m >= 0}
    assert near0 == {"train": 680, "park": 90}
    assert HK[h0["kind"]] == "Apartment building" and HK[h1["kind"]] == "Housing area"
    # the OSM link is dropped only where the id rebuilds it exactly
    assert "osm" not in h0 and "osm" not in h1 and h2["osm"] == "relation/9"
    # packing twice changes nothing
    again, ev2 = pack.pack_data("test", out)
    assert again is out and ev2 is None


def test_contact_fields():
    c = contacts.contact({"phone": "+61 2 9000 0000;+61 2 9000 0001", "website": "example.com.au", "email": "hi@example.com.au",
                          "opening_hours": "Mo-Fr 09:00-17:00", "addr:housenumber": "1", "addr:street": "George Street"})
    assert c == {"ph": "+61 2 9000 0000", "web": "https://example.com.au", "em": "hi@example.com.au",
                 "oh": "Mo-Fr 09:00-17:00", "ad": "1 George Street"}
    bad = contacts.contact({"phone": "12", "website": "javascript:alert(1)", "email": "not an email"})
    assert bad == {}
