# Flat Finder · Sydney & Nepal

**Live site: https://kaushalsapkota.github.io/dev-learning-hub/** (open it, tap the locate button, choose Allow)

![Greater Sydney on the Day map, every train line in its colour](docs/greater-sydney-lines.png)

A living 3D map of the whole world (true-colour imagery, real terrain, every road and street with its name, 3D buildings everywhere), with Flat Finder data on top for every suburb of **Greater Sydney** (Penrith, Liverpool, Campbelltown, Hurstville, the Blue Mountains, the Hawkesbury, the Central Coast: 1,060 suburbs), **Brisbane, Perth, Adelaide, Canberra, Newcastle, Wollongong** and **Melbourne**, and every ward of the **Kathmandu Valley, Pokhara, Chitwan, Gaindakot and Biratnagar**. Pick bedrooms, home type, a rent or buy budget, and how far you are willing to walk to a station, bus stop, park, beach, supermarket, school, hospital or gym, and watch the places that fit light up.

What is in it, at a glance:

- **Every train, metro, light-rail and tram line** in its network's own colour, with little trains running along them, line badges on every station, and the elevation profile of any line you pick.
- **Six base maps**: Day map (default), Earth (satellite imagery), Vivid, Night, Dark map and **Maptoolkit** (free OpenStreetMap vector maps in seven styles, with Maptoolkit's 3D buildings, trees and legend).
- **Real-roof 3D landmarks** built with **Blosm** (a Blender add-on) from OpenStreetMap: Kathmandu, Patan and Bhaktapur Durbar Squares, Boudhanath, Swayambhu, Sydney's harbour and CBD, Melbourne's CBD.
- **Flat Finder Weekly** (`weekly.html`): a brief for every city, every Monday: official rents that moved, the cheapest 2-bedroom units near a station, the week ahead (live forecast, public holidays), every line with its length and heights, 3D landmarks, what is new on the map, jobs and homes links, past issues and an RSS feed.
- **One Map menu** (top left) keeps the map clear: every Maptoolkit map (Summer, Hiking, Winter, Street, Light, Dark, Cycling, in Maptoolkit's official 3D versions), a label-language picker (local names or 13 languages), this app's own looks, the time of day and weather, and quick flights to each city's landmarks and districts, or out to every city.
- Live weather and rain radar, a sun you can move through the day, flowing rivers, scenic flights, and "Explore anywhere" reports for any point on Earth. Zoom out past the city and the globe shows the real Earth among stars, the Moon, satellites and shooting stars (`web/src/space.js`). The Weekly page keeps the animated landscape header (the Himalaya with prayer flags, or a city skyline).

A new build in the spirit of [kairothq/flat-finder](https://github.com/kairothq/flat-finder) (Gurugram): primary sources only, nothing estimated, every number links to where it came from.

## The globe and its base maps

- **Day map** (default): a clean light map with hill shading and 3D terrain, rivers that flow and water that shimmers.
- **Earth**: Esri World Imagery in true colour on a 3D globe, government aerial photos over NSW and Victoria, Mapzen/AWS open elevation for real terrain (the Himalaya rise behind Pokhara), a blue atmosphere and stars. Anywhere on the planet you can zoom to street level: every road from motorways to footpaths, street names, rail, borders, water names and 3D buildings, all from OpenStreetMap via OpenFreeMap.
- **Vivid**: an original game-like look, pastel by day and neon after dark, with a heads-up compass.
- **Night** and **Dark map**: the dark looks.
- **Maptoolkit**: see below.
- All of them from the layers button (bottom right). The sun moves with the real time (or the slider), and lights the 3D buildings and landmarks from its true direction.
- Drag to move; right-drag (or two fingers) to tilt and turn, like Google Earth. The compass resets north.
- Glowing pins mark the cities that have Flat Finder data; click one to fly there.
- Search finds suburbs, wards, toles and buildings in the data, and any place on Earth (OpenStreetMap search via Photon).

## Flat Finder Weekly

`weekly.html#<city>` (the "Weekly" button on the map) is a newsletter-style brief, rebuilt every week by `pipeline/weekly.py` from the city's data:

- **Rent watch** (cities with official rents): the median of new leases, the biggest yearly rises and falls (postcodes with 30+ new leases), the cheapest 2-bedroom units within 1 km of a station, the busiest markets. Suburbs sharing a postcode share its official figures and are listed together.
- **Where the homes are** (Nepal, where no rents are published): wards with the most apartment blocks and the most everyday places.
- **The week ahead**: the live 7-day forecast (Open-Meteo) and public holidays for the state or country (the `holidays` library).
- **Getting around**: every line with its length, its stations on the map and its lowest and highest ground (Open-Meteo heights), the longest line, the one that climbs highest, the biggest interchange.
- **3D landmarks** with "Fly there in 3D" links, **New on the map** (`data/changelog.json`), **Jobs, homes and getting around** links (SEEK, Indeed, LinkedIn, Jora, realestate.com.au, Domain, Flatmates, journey planners; merojob, Nepal Homes and others for Nepal), **Past issues**, and an **RSS feed** per city (`weekly/<city>.xml`). There is no email sign-up: the site stores nothing about its visitors.

## Trains, metro, light rail and trams

Sydney and Melbourne show every line of their own networks, from OpenStreetMap's route relations (`pipeline/transit.py`):

- **Sydney**: Sydney Trains T1 to T9, Sydney Metro M1, light rail L1 to L4 (Parramatta's L4 included) and the intercity lines through the city (Blue Mountains, Central Coast & Newcastle, South Coast, Southern Highlands), each in its official colour.
- **Melbourne**: every Metro Trains line (Sunbury, Pakenham and Cranbourne through the Metro Tunnel; Werribee, Williamstown and Sandringham; Frankston; the Burnley, Clifton Hill and Northern groups), V/Line regional lines, and every tram route.
- **On the map**: each line glows in its colour with a white casing, pulses of light flow along the track, and little trains run both ways (a stylised speed so you can see them move; not a timetable).
- **Station badges**: every station shows the lines that stop there (on the map, on suburb and building cards under "nearest station", and in Explore reports): Penrith `T1` `BMT`, Liverpool `T2` `T3` `T5`, Campbelltown `T8` `SHL`, Town Hall `T1` `T2` `T3` `T4` `T8` `T9` ...
- **Lines legend** (layers menu): tap a line to follow it across the map; the others fade, and its **elevation profile** opens (Maptoolkit's elevation control, with 100 heights along the line from Open-Meteo): the Blue Mountains Line climbs past 1,000 m.
- Switches for the lines and the moving trains are in the layers menu.

![Central Sydney: every line with its station badges](docs/central-sydney-lines.png)

## Maptoolkit maps

[Maptoolkit.org](https://www.maptoolkit.org/) serves free OpenStreetMap vector maps with no API key. Pick **Maptoolkit** in the layers menu, then a style: **Summer** (default), **Hiking** (trails and contours, made for Nepal), **Winter**, **Street**, **Light**, **Dark** or **Cycling**, and optionally **English labels** (Nepal's local labels are in Devanagari). Inside Maptoolkit's maps:

- their own style is loaded unchanged from their servers, with hill shading, contour lines, water depths and 3D terrain from their elevation tiles (mapterhorn), and this app's layers (suburbs, buildings, places, train lines, rain radar) drawn on top;
- **Maptoolkit's 3D scene** (Street and Summer): buildings with their roof shapes, landmarks and 3D trees, from zoom 12-15;
- **Maptoolkit's legend**: what each colour and line on screen means;
- **Maptoolkit's logo and the "© Maptoolkit © Openstreetmap" line** stay visible and uncovered, as their licence requires.

Maptoolkit's [Community License](https://www.maptoolkit.org/tos/) in short: it is free for non-commercial and educational use, open-source projects, and small businesses (under EUR 1M revenue and 10 staff), and is meant for professional use rather than purely personal use; the logo and the copyright line must always be visible; tiles, fonts and icons must come from Maptoolkit's own servers (no proxying or downloading in bulk); and the map may not be used in screenshots for printed or static documents. Read the full terms before relying on it.

### MapLibre

The map runs on [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) 6. Every layer the app defines is checked against the [MapLibre Style Spec](https://github.com/maplibre/maplibre-style-spec) by the official validator in the tests (`web/src/style.test.js`), and Maptoolkit's styles are Style Spec documents loaded as they are. MapLibre 6 also reads [MapLibre Tiles (MLT)](https://github.com/maplibre/maplibre-tile-spec); OpenFreeMap and Maptoolkit serve classic vector tiles today, and the map reads whichever a server sends. [Martin](https://github.com/maplibre/martin) is a tile server: it needs a machine running all the time, which GitHub Pages does not offer, so this site ships its own data as files instead; Martin is the way to serve it as tiles from a server later. [MapLibre Native](https://github.com/maplibre/maplibre-native) is for iPhone and Android apps rather than websites; the same styles and data would work in such an app.

## Real-roof 3D landmarks (Blosm)

At street zoom, these places are drawn as true 3D models with their real roof shapes, heights, building parts and OpenStreetMap colours (pagoda tiers, domes, hipped and gabled roofs), instead of flat-topped boxes:

| City | Landmark models |
|---|---|
| Kathmandu Valley | Kathmandu Durbar Square (Basantapur), Patan Durbar Square, Bhaktapur Durbar Square and Taumadhi, Boudhanath Stupa, Swayambhunath |
| Sydney | Circular Quay, the Opera House and The Rocks; the CBD towers |
| Melbourne | the CBD and Federation Square |

They are made in the data pipeline with [Blosm](https://github.com/vvoovv/blosm) (GPL-3.0), a Blender add-on that turns OpenStreetMap buildings into 3D meshes, run headless through Blender's Python module (`pipeline/blosm_models.py`), exported as glTF, compressed with gltfpack (meshopt, 20-210 kB each) and drawn in the map with three.js (`web/src/models.js`), lit by the app's sun. The basemap's flat boxes are flattened under each model. Blosm is used as a tool; none of its code ships with the site.

![Kathmandu Durbar Square built with Blosm: real roofs and OpenStreetMap's colours](docs/kathmandu-durbar-blosm.png)

![Sydney's CBD at dusk in Earth view: the landmark models lit like windows](docs/sydney-cbd-earth-dusk.png)

## A 3D marker designed in code (OpenJSCAD)

When a card is open, a little 3D house on a pin floats over that suburb's centre or on that building's roof, bobbing and turning slowly, so the eye finds it from anywhere on the map. It is designed in code with [OpenJSCAD](https://github.com/jscad/OpenJSCAD.org) (`@jscad/modeling`, MIT): `web/scripts/design-markers.mjs` builds the walls, door and window cut-outs, gabled roof, chimney and pin from parameters, writes glTF with glTF-Transform and compresses it with gltfpack (30 kB). Change a number in the script and run `node scripts/design-markers.mjs` to redesign it. `web/src/marker3d.js` draws it with three.js, which loads only the first time a card opens.

## Contacts

Every suburb, ward and building card has a **Contacts** section, loaded only when a card opens (`data/<city>-contacts.json`, made by `pipeline/contacts.py`):
- **Renting help** (free, official): NSW Fair Trading and the Tenants Advice Line; Consumer Affairs Victoria, Tenants Victoria and VCAT; Queensland's RTA and QSTARS; Consumer Protection WA; CBS and RentRight SA; Legal Aid ACT's Tenancy Advice Service and ACAT; plus the local Tenants Advice and Advocacy Service for Sydney, the Hunter and the Illawarra. Numbers, hours and links were checked on 30 November 2026 against each service's own page (`data/renter_help.json`, with the page each came from).
- **Council or municipality**: phone, email and website from OpenStreetMap, with official websites from Wikidata where OpenStreetMap has none (`data/council_websites.json`).
- **Real estate agents and property managers**: those in the suburb, or the nearest few to a building, from OpenStreetMap (about 480 in Sydney, 500 in Melbourne, 195 in Brisbane), with phone, website and email where mapped; agency groups' own sites from Wikidata (`data/agency_brand_websites.json`); otherwise a Maps link that shows their current phone and hours.
- **Schools, childcare, health, shops and services** in the suburb with their phone, website, email and opening hours from OpenStreetMap.

Only businesses and public services are listed, never private people. Phone numbers are tap-to-call.

## Explore anywhere on Earth

Zoomed in, tap any spot (or right-click / long-press anywhere): a pin drops with a 10-minute-walk circle and a live report for that exact point.
- **Address**: the official NSW address register (NSW Spatial Services) inside New South Wales; OpenStreetMap (Photon) elsewhere.
- **Everyday needs within a 10-minute walk** (supermarket, stop, school or childcare, clinic, pharmacy, park, cafe, bank): the nearest of each with walking minutes, and how many of each are inside the walk, live from OpenStreetMap (Overpass). Walking lines are drawn to each.
- **Height above sea level** and **the weather there now** (Open-Meteo), and where the sun is.
- Links to Apple Maps (Look Around on iPhone and Mac), Google Maps, OpenStreetMap and local rental sites.

## Live weather

The weather button beside the sun shows the conditions now for the city (Open-Meteo, updated every 10 minutes): temperature, feels-like, wind and gusts, rain, humidity, cloud, UV, sunrise and sunset, and the next 24 hours. Tap an hour and the map shows it: the sun moves to that hour, cloud dims the light, and rain, drizzle, storms (with lightning), snow and fog are drawn over the map when they are forecast. "Live rain radar" loops the last two hours of radar (RainViewer).

## Imagery

Global satellite imagery (Esri) everywhere, down to zoom 18 (deeper tiles in much of the world, Nepal included, are "not available" placeholders, so the map stretches zoom 18 instead). Where governments publish better photos, they are used on top: **NSW Spatial Services aerial imagery** across New South Wales (Sydney) and **Vicmap aerial imagery** across Victoria (Melbourne), both to zoom 20.

## Your location

The locate button (bottom right) asks the browser for your position, puts a pulsing blue dot with its accuracy circle on the map, opens the suburb or ward you are in, and adds "Closest to me" to the results sort. Your position stays in your browser.

It works in Chrome, Safari, Firefox, Edge and Samsung Internet on computers, iPhone, iPad and Android, as long as the site is opened over **https** (GitHub Pages, Cloudflare Pages, Netlify are all https). If location is blocked, the app shows the exact steps for the browser and device you are on. A preview embedded in another page (such as a Claude artifact) cannot use location: open the site directly.

## Cities

| City | Areas | Prices | Buildings and amenities |
|---|---|---|---|
| **Sydney**, Australia (all of ABS Greater Sydney: the city, the west to Penrith and the Blue Mountains, the Hawkesbury, the south-west to Liverpool, Campbelltown, Camden and Wollondilly, the Sutherland Shire, the Central Coast, the north to Hornsby and the Northern Beaches) | 1,060 suburbs (OSM), **official postcodes** for 1,042 from NSW Spatial Services' suburb boundaries | **official** NSW Government rents and sale prices by postcode | OpenStreetMap; every train, metro and light-rail line |
| **Melbourne**, Australia | 297 suburbs (OSM, with postcodes) | **official** Homes Victoria Rental Report by suburb: being added (see below) | OpenStreetMap; every train line and tram route |
| **Brisbane**, **Perth**, **Adelaide**, **Canberra**, Australia | every suburb (OSM) | official state figures being added (Queensland RTA, WA, SA and ACT sources linked in each city's Weekly) | OpenStreetMap; train, light-rail and tram lines |
| **Newcastle**, **Wollongong**, Australia | every suburb (OSM), official NSW postcodes | **official** NSW Government rents by postcode | OpenStreetMap; light rail and the intercity lines |
| **Kathmandu Valley**, Nepal (Kathmandu, Lalitpur, Bhaktapur) | wards (OSM), with tole/neighbourhood names | none published, see below | OpenStreetMap |
| **Pokhara**, Nepal | wards (OSM) | none published | OpenStreetMap |
| **Chitwan (Bharatpur)**, Nepal (Bharatpur, Ratnanagar/Sauraha, Khairahani, Kalika) | wards (OSM) | none published | OpenStreetMap |
| **Gaindakot**, Nepal | wards (OSM) | none published | OpenStreetMap |
| **Biratnagar**, Nepal | wards (OSM) | none published | OpenStreetMap |

## What the colours mean

- **Bright (green to purple)**: matches your search. The colour runs from the cheapest to the dearest matching suburb.
- **Amber**: passes everything we can check, but no price is published there for that bedroom count.
- **Dark**: does not match.

Dots are apartment blocks, multi-storey residential buildings and named housing colonies, sized by floors.

## Where the numbers come from

**Sydney rents**: [NSW Government DCJ Rent and Sales Report](https://dcj.nsw.gov.au/about-us/families-and-communities-statistics/housing-rent-and-sales/rent-and-sales-report.html), the median weekly rent of *new bonds lodged* with NSW Fair Trading, by postcode × home type (unit, townhouse, house) × bedrooms (studio to 4+), with the middle half (first to third quartile), lease counts, and quarterly and yearly change. Where the government suppresses a figure (30 or fewer bonds), the app shows "suppressed", never a guess.

**Melbourne rents**: Homes Victoria's [Rental Report](https://www.dffh.vic.gov.au/publications/rental-report) publishes the moving annual median weekly rent of new lettings by suburb group, for 1 to 3 bedroom flats and 2 to 4 bedroom houses. Victoria's sites refuse automated downloads, so the workbook ("Moving Annual Rents by Suburb", latest quarter, from the page above or from [DataVic](https://discover.data.vic.gov.au/dataset/rental-report-quarterly-moving-annual-rents-by-suburb-and-town)) is added by hand: put it in `pipeline/raw/vic/` and run `python3 vic_rent.py raw/vic/<file>.xlsx`, then `python3 build.py melbourne`. Each suburb of a group gets the group's figures.

**Sydney sale prices**: the same report's settled sale prices by postcode, strata (units) and non-strata (houses). NSW does not split sales by bedrooms, so neither do we.

**Nepal rents**: Nepal has no open, official rent or sale dataset by area. Rather than invent one, Nepal areas are matched on location and amenities, and each card links to live listings (Nepal Homes, Hamrobazaar, Ghar Gharana). Hand-checked rents can be added to `data/verified/<city>.json` (format below) and appear on the cards.

**Everything else**: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL): suburb and ward outlines, buildings (name, address, floors, year, number of flats where mapped), stations, light rail, ferries, bus stops and bus parks, parks, beaches, playgrounds, schools, childcare, universities, hospitals, clinics, pharmacies, supermarkets, shopping centres, cafes, gyms, banks, police and libraries.

**Distances** are straight lines from the building (or the area's centre) to the nearest mapped place; real walks are a little longer. Walking minutes assume 80 m a minute.

## Each card shows

- **Suburb / ward**: council or municipality, postcode, size, neighbourhood names inside; counts of stations, parks, schools, shops, cafes, clinics and bus stops; the full rent table by type and bedrooms with spreads and trends; sale prices; nearest of 15 kinds of place with names and walking minutes; links to live listings (Domain, realestate.com.au, Flatmates / Nepal Homes, Hamrobazaar), Google Maps, OpenStreetMap and Wikipedia; every mapped apartment block in it.
- **Building**: floors, flats, year, operator, the suburb's unit rents by bedroom, nearest of 16 kinds of place, directions.
- **Contacts** on both: renting help lines, the council, the nearest agents and property managers, and local places with phone, website and hours (see Contacts above).

## Download the data

- `/data/<city>-areas.csv`: one row per suburb or ward, with rents per bedroom, sale medians and nearest distances.
- `/data/<city>-homes.csv`: one row per building, with distances.
- "Export CSV" on the site downloads whatever your filters currently match.

## Host it (free)

The live site is the built `web/dist` folder, published from the `gh-pages` branch of [kaushalsapkota/dev-learning-hub](https://github.com/kaushalsapkota/dev-learning-hub) with GitHub Pages (the project's source is in that repository's `flat-finder-sydney-nepal/` folder and on its `flat-finder` branch):

```bash
cd web && npm ci && npx vitest run && npx vite build   # -> web/dist
```

Copy the contents of `web/dist` (plus an empty `.nojekyll` file) to the `gh-pages` branch and push; GitHub serves it within a minute.
For a standalone repository, `.github/workflows/pages.yml` does the same automatically on every push to `main` (Settings → Pages → Source: GitHub Actions).

## Run it

```bash
cd pipeline
pip install openpyxl osmium
python3 nsw_rent.py                       # parse raw/nsw/rent.xlsx + sales.xlsx (download the latest from the DCJ page above)
python3 fetch.py                          # OpenStreetMap via Overpass, tiled, cached, resumable
python3 pbf_extract.py sydney raw/osm/sydney.osm.pbf   # or read a city from a .pbf extract (BBBike, Geofabrik)
python3 fetch_extra.py sydney-ring        # Greater Sydney beyond the extract + official NSW suburb postcodes
python3 fetch_extra.py routes sydney      # train / metro / light-rail / tram route relations (also: melbourne)
python3 fetch_extra.py sydney-outer       # the rest of ABS Greater Sydney: Blue Mountains, Hawkesbury, Central Coast, Wollondilly
python3 fetch_extra.py nsw-postcodes newcastle   # official postcodes for another NSW city
bash add_cities.sh                        # Brisbane, Perth, Adelaide, Canberra (BBBike extracts), Newcastle, Wollongong (Overpass)
python3 transit.py sydney melbourne       # -> out/<city>_transit.json: lines, colours, stop positions, train runs
python3 build.py                          # -> web/public/data/ (python3 build.py --transit <city> refreshes lines only); packs each city (pack.py)
python3 contacts.py                       # -> web/public/data/<city>-contacts.json: agents, councils, renting help, places' phones and websites
pip install holidays && python3 weekly.py # -> web/public/weekly/: this week's brief for every city, the archive and RSS feeds

# real-roof 3D landmarks (optional): Blender's Python module + the Blosm add-on
python3.13 -m venv ~/blender-venv && ~/blender-venv/bin/pip install bpy==5.3.0
git clone -b release https://github.com/vvoovv/blosm ~/vvoovv/blosm
python3 blosm_models.py fetch && ~/blender-venv/bin/python blosm_models.py build   # -> web/public/models/

cd ../web && npm install && npm run dev
```

The web app uses MapLibre GL JS 6, three.js (loaded only near a 3D landmark or when a card's 3D marker shows), and Maptoolkit's MapLibre plugins (logo, legend, 3D scene, elevation profile; loaded only with a Maptoolkit map or a line's height profile).

### Speed

- The app's own code is about 55 kB (gzipped); the map engine (MapLibre, about 300 kB) is a separate file that browsers keep between updates.
- City data is packed (`pipeline/pack.py`): each building's distances are one short list instead of named objects, the names are found in the browser when a card opens, and the research log is its own file fetched after the map is up. Sydney's file went from 16.2 MB to 7.1 MB (1.25 MB over the network).
- Building footprints, contacts, three.js and Maptoolkit's controls load only when needed; 3x phone screens draw at 2x.
- A service worker (`web/public/sw.js`) keeps the app and its data in the browser, so repeat visits start from there and refresh in the background. Add `?nosw` to the address to switch it off.
- Moving trains wait while the base map's tiles load, and decorative motion rests while the map moves.

Tests: `cd web && npx vitest run`.

Cities live in `data/cities.json` (bounding box, currency, rent period, time zone, and for Nepal an `area_filter` that keeps one municipality's wards when neighbours share the box, e.g. Bharatpur and Gaindakot across the Narayani). To add one, add a line there and run `fetch.py <city>` (or `pbf_extract.py <city> <extract.osm.pbf>`) and `build.py <city>`. Australian cities need their state's rent table: `nsw_rent.py` for NSW, `vic_rent.py` for Victoria.

Useful links: `#sydney`, `#kathmandu`, `#pokhara`, `?map=earth` (or `light`, `vivid`, `night`, `streets`, `mtk`), `?mtk=hiking` (a Maptoolkit style), `?open=<id>` opens one suburb, ward or building. Press `/` to search suburbs, postcodes, tole names or buildings.

## Add verified research

`data/verified/<city>.json` holds rows a person read on a primary source:

```json
[{ "area": "Kathmandu-10", "home": "Civil Homes", "bedrooms": 2, "rent": 35000, "period": "month",
   "currency": "NPR", "source": "https://...", "checked": "2026-11-29", "note": "2BHK, furnished" }]
```

Rows without a source link are rejected by the build.
