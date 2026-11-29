# Flat Finder · Sydney & Nepal

Every suburb of Greater Sydney and every ward of the Kathmandu Valley and Pokhara on one map. Pick bedrooms, home type, a rent or buy budget, and how far you are willing to walk to a station, bus stop, park, beach, supermarket, school, hospital or gym, and watch the places that fit light up.

A new build in the spirit of [kairothq/flat-finder](https://github.com/kairothq/flat-finder) (Gurugram): primary sources only, nothing estimated, every number links to where it came from.

## Cities

| City | Areas | Prices | Buildings and amenities |
|---|---|---|---|
| **Sydney**, Australia | suburbs (OSM, with postcodes) | **official** NSW Government rents and sale prices by postcode | OpenStreetMap |
| **Kathmandu Valley**, Nepal (Kathmandu, Lalitpur, Bhaktapur) | wards (OSM), with tole/neighbourhood names | none published, see below | OpenStreetMap |
| **Pokhara**, Nepal | wards (OSM) | none published | OpenStreetMap |

## What the colours mean

- **Bright (green to purple)**: matches your search. The colour runs from the cheapest to the dearest matching suburb.
- **Amber**: passes everything we can check, but no price is published there for that bedroom count.
- **Dark**: does not match.

Dots are apartment blocks, multi-storey residential buildings and named housing colonies, sized by floors.

## Where the numbers come from

**Sydney rents**: [NSW Government DCJ Rent and Sales Report](https://dcj.nsw.gov.au/about-us/families-and-communities-statistics/housing-rent-and-sales/rent-and-sales-report.html), the median weekly rent of *new bonds lodged* with NSW Fair Trading, by postcode × home type (unit, townhouse, house) × bedrooms (studio to 4+), with the middle half (first to third quartile), lease counts, and quarterly and yearly change. Where the government suppresses a figure (30 or fewer bonds), the app shows "suppressed", never a guess.

**Sydney sale prices**: the same report's settled sale prices by postcode, strata (units) and non-strata (houses). NSW does not split sales by bedrooms, so neither do we.

**Nepal rents**: Nepal has no open, official rent or sale dataset by area. Rather than invent one, Nepal areas are matched on location and amenities, and each card links to live listings (Nepal Homes, Hamrobazaar, Ghar Gharana). Hand-checked rents can be added to `data/verified/<city>.json` (format below) and appear on the cards.

**Everything else**: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL): suburb and ward outlines, buildings (name, address, floors, year, number of flats where mapped), stations, light rail, ferries, bus stops and bus parks, parks, beaches, playgrounds, schools, childcare, universities, hospitals, clinics, pharmacies, supermarkets, shopping centres, cafes, gyms, banks, police and libraries.

**Distances** are straight lines from the building (or the area's centre) to the nearest mapped place; real walks are a little longer. Walking minutes assume 80 m a minute.

## Each card shows

- **Suburb / ward**: council or municipality, postcode, size, neighbourhood names inside; counts of stations, parks, schools, shops, cafes, clinics and bus stops; the full rent table by type and bedrooms with spreads and trends; sale prices; nearest of 15 kinds of place with names and walking minutes; links to live listings (Domain, realestate.com.au, Flatmates / Nepal Homes, Hamrobazaar), Google Maps, OpenStreetMap and Wikipedia; every mapped apartment block in it.
- **Building**: floors, flats, year, operator, the suburb's unit rents by bedroom, nearest of 16 kinds of place, directions.

## Download the data

- `/data/<city>-areas.csv`: one row per suburb or ward, with rents per bedroom, sale medians and nearest distances.
- `/data/<city>-homes.csv`: one row per building, with distances.
- "Export CSV" on the site downloads whatever your filters currently match.

## Run it

```bash
cd pipeline
pip install openpyxl
python3 nsw_rent.py                 # parse raw/nsw/rent.xlsx + sales.xlsx (download the latest from the DCJ page above)
python3 fetch.py                    # OpenStreetMap via Overpass, tiled, cached, resumable
python3 build.py                    # -> web/public/data/

cd ../web && npm install && npm run dev
```

Tests: `cd web && npx vitest run`.

Cities live in `data/cities.json` (bounding box, currency, rent period). To add one (Melbourne, Biratnagar, ...), add a line there and run `fetch.py <city>` and `build.py <city>`. Australian cities outside NSW need that state's rent data in place of `nsw_rent.py`.

Useful links: `?city=sydney`, `?city=kathmandu`, `?city=pokhara`, `?open=<id>` opens one suburb, ward or building. Press `/` to search suburbs, postcodes, tole names or buildings.

## Add verified research

`data/verified/<city>.json` holds rows a person read on a primary source:

```json
[{ "area": "Kathmandu-10", "home": "Civil Homes", "bedrooms": 2, "rent": 35000, "period": "month",
   "currency": "NPR", "source": "https://...", "checked": "2026-11-29", "note": "2BHK, furnished" }]
```

Rows without a source link are rejected by the build.
