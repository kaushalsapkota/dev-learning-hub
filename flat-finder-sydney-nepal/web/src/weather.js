// Live weather from Open-Meteo (free, no key, worldwide): conditions now and hour by hour, plus elevation.
// WMO weather codes -> words, an icon, and which effect the map should show.

const WMO = {
  0: ['Clear sky', '☀', 'clear'], 1: ['Mainly clear', '🌤', 'clear'], 2: ['Partly cloudy', '⛅', 'cloud'], 3: ['Overcast', '☁', 'cloud'],
  45: ['Fog', '🌫', 'fog'], 48: ['Freezing fog', '🌫', 'fog'],
  51: ['Light drizzle', '🌦', 'drizzle'], 53: ['Drizzle', '🌦', 'drizzle'], 55: ['Heavy drizzle', '🌧', 'drizzle'],
  56: ['Freezing drizzle', '🌧', 'drizzle'], 57: ['Freezing drizzle', '🌧', 'drizzle'],
  61: ['Light rain', '🌦', 'rain'], 63: ['Rain', '🌧', 'rain'], 65: ['Heavy rain', '🌧', 'rain'], 66: ['Freezing rain', '🌧', 'rain'], 67: ['Freezing rain', '🌧', 'rain'],
  71: ['Light snow', '🌨', 'snow'], 73: ['Snow', '🌨', 'snow'], 75: ['Heavy snow', '❄', 'snow'], 77: ['Snow grains', '🌨', 'snow'],
  80: ['Rain showers', '🌦', 'rain'], 81: ['Rain showers', '🌧', 'rain'], 82: ['Violent showers', '⛈', 'rain'],
  85: ['Snow showers', '🌨', 'snow'], 86: ['Snow showers', '❄', 'snow'],
  95: ['Thunderstorm', '⛈', 'storm'], 96: ['Thunderstorm, hail', '⛈', 'storm'], 99: ['Thunderstorm, hail', '⛈', 'storm'],
};

export function describe(code, isDay = 1) {
  const w = WMO[code] || ['Unknown', '·', 'clear'];
  let icon = w[1];
  if (!isDay && (code === 0 || code === 1)) icon = '🌙';
  return { label: w[0], icon, fx: w[2] };
}

const CUR = 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day';
const HOURLY = 'temperature_2m,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,is_day';

export function forecastUrl(lat, lng) {
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=${CUR}&hourly=${HOURLY}` +
    '&daily=sunrise,sunset,uv_index_max,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&forecast_days=2&wind_speed_unit=kmh';
}

/** Raw Open-Meteo JSON -> a tidy report: now, the next 24 hours (local time), today's sunrise/sunset. */
export function parseForecast(j) {
  const c = j.current || {};
  const now = { time: c.time, temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, rain: c.precipitation,
    code: c.weather_code, cloud: c.cloud_cover, wind: c.wind_speed_10m, windDir: c.wind_direction_10m, gusts: c.wind_gusts_10m, isDay: c.is_day,
    ...describe(c.weather_code, c.is_day) };
  const h = j.hourly || {};
  const hours = (h.time || []).map((t, i) => ({ time: t, hour: +t.slice(11, 13), date: t.slice(0, 10), temp: h.temperature_2m[i], pop: h.precipitation_probability?.[i],
    rain: h.precipitation[i], code: h.weather_code[i], cloud: h.cloud_cover[i], wind: h.wind_speed_10m[i], isDay: h.is_day[i], ...describe(h.weather_code[i], h.is_day[i]) }));
  const startIdx = Math.max(0, hours.findIndex((x) => x.time.slice(0, 13) >= (c.time || '').slice(0, 13)));
  const d = j.daily || {};
  return {
    now, hours, next24: hours.slice(startIdx, startIdx + 24), tz: j.timezone, tzAbbr: j.timezone_abbreviation, elevation: j.elevation,
    today: { sunrise: d.sunrise?.[0]?.slice(11), sunset: d.sunset?.[0]?.slice(11), uv: d.uv_index_max?.[0], max: d.temperature_2m_max?.[0], min: d.temperature_2m_min?.[0], rain: d.precipitation_sum?.[0] },
  };
}

/** The forecast hour for a local clock time today (minutes after midnight). */
export function hourAt(report, minutes, day = 0) {
  if (!report?.hours?.length) return null;
  const d0 = new Date(`${(report.now.time || report.hours[0].time).slice(0, 10)}T00:00:00Z`);
  const date = new Date(d0.getTime() + day * 86400000).toISOString().slice(0, 10);
  const hh = Math.floor(minutes / 60);
  return report.hours.find((x) => x.date === date && x.hour === hh) || null;
}

export async function fetchWeather(lat, lng, tries = 3) {
  for (let i = 0; ; i++) {
    const r = await fetch(forecastUrl(lat, lng)).catch(() => null);
    if (r?.ok) return parseForecast(await r.json());
    // the free service answers 429 to bursts: wait and ask again before giving up
    if (i >= tries - 1) throw new Error(`weather ${r ? r.status : 'offline'}`);
    await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
  }
}

/** Height above sea level (Copernicus 90 m DEM via Open-Meteo). */
export async function fetchElevation(lat, lng) {
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(5)}&longitude=${lng.toFixed(5)}`);
    const e = (await r.json()).elevation?.[0];
    return Number.isFinite(e) ? Math.round(e) : null;
  } catch {
    return null;
  }
}

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const windFrom = (deg) => (deg == null ? '' : DIRS[Math.round(deg / 45) % 8]);
