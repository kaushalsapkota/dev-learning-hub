# Flat Finder · Sydney & Nepal

**Live site: https://kaushalsapkota.github.io/dev-learning-hub/** (open it, tap the locate button, choose Allow)

![Sydney at golden hour](docs/live-1-sydney-locate.png)

A Google Earth-style globe of the whole world (true-colour imagery, real terrain, every road and street with its name, 3D buildings everywhere), with Flat Finder data on top for every suburb of Sydney and every ward of the Kathmandu Valley and Pokhara. Pick bedrooms, home type, a rent or buy budget, and how far you are willing to walk to a station, bus stop, park, beach, supermarket, school, hospital or gym, and watch the places that fit light up.

A new build in the spirit of [kairothq/flat-finder](https://github.com/kairothq/flat-finder) (Gurugram): primary sources only, nothing estimated, every number links to where it came from.

## The globe

- **Earth view** (default): Esri World Imagery in true colour on a 3D globe, Mapzen/AWS open elevation for real terrain (the Himalaya rise behind Pokhara), a blue atmosphere and stars. Anywhere on the planet you can zoom to street level: every road from motorways to footpaths, street names, rail, borders, water names and 3D buildings, all from OpenStreetMap via OpenFreeMap.
- **Night, Dark map, Day map**: the other looks, from the layers button.
- Drag to move; right-drag (or two fingers) to tilt and turn, like Google Earth. The compass resets north.
- Glowing pins mark the cities that have Flat Finder data; click one to fly there.
- Search finds suburbs, wards, toles and buildings in the data, and any place on Earth (OpenStreetMap search via Photon).

## Your location

The locate button (bottom right) asks the browser for your position, puts a pulsing blue dot with its accuracy circle on the map, opens the suburb or ward you are in, and adds "Closest to me" to the results sort. Your position stays in your browser.

It works in Chrome, Safari, Firefox, Edge and Samsung Internet on computers, iPhone, iPad and Android, as long as the site is opened over **https** (GitHub Pages, Cloudflare Pages, Netlify are all https). If location is blocked, the app shows the exact steps for the browser and device you are on. A preview embedded in another page (such as a Claude artifact) cannot use location: open the site directly.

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

## Host it (free)

The live site is the built `web/dist` folder, published from the `gh-pages` branch of this repository with GitHub Pages:

```bash
cd web && npm ci && npx vitest run && npx vite build   # -> web/dist
```

Copy the contents of `web/dist` (plus an empty `.nojekyll` file) to the `gh-pages` branch and push; GitHub serves it within a minute.
For a standalone repository, `.github/workflows/pages.yml` does the same automatically on every push to `main` (Settings → Pages → Source: GitHub Actions).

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
