// Pure maths, no DOM: shared by the map and the tests.

// Sun position (low-precision NOAA / Astronomical Almanac formula, good to a fraction of a degree).
export function sunPosition(date, lat, lng) {
  const rad = Math.PI / 180;
  const d = date.getTime() / 86400000 - 10957.5; // days since 2000-01-01 12:00 UTC
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const ha = (gmst * 15 + lng) * rad - ra;
  const phi = lat * rad;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha));
  const azS = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)); // from south, westwards
  return { alt: alt / rad, az: ((azS / rad + 180) % 360 + 360) % 360 }; // az from north, clockwise
}


/** Minutes to add to UTC for an IANA time zone at a given moment (handles daylight saving). */
export function tzOffsetMinutes(timeZone, date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(date).filter((p) => p.type !== 'literal').map((p) => [p.type, +p.value]));
  const asUTC = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return Math.round((asUTC - date.getTime()) / 60000);
}

/** The moment that is `minutes` past local midnight today, in a time zone. */
export function localTimeToday(timeZone, minutes, now = new Date()) {
  const off = tzOffsetMinutes(timeZone, now);
  const local = new Date(now.getTime() + off * 60000);
  const midnightUTC = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - off * 60000;
  return new Date(midnightUTC + minutes * 60000);
}
