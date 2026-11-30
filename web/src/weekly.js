// Flat Finder Weekly: this week's brief for a city, rendered from weekly/<city>.json (built by pipeline/weekly.py),
// with the live 7-day forecast fetched here so it is always current.
import { createHero } from './hero.js';
import { sunPosition } from './sun.js';
import { describe } from './weather.js';
import './weekly.css';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtDay = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-AU', opts);
const MODE = { train: 'Trains', metro: 'Metro', light_rail: 'Light rail', tram: 'Trams' };
let index = {};
let hero = null;

function ink(hex) {
  const h = (hex || '#888').replace('#', '');
  const v = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) > 165 ? '#14161a' : '#ffffff';
}
const badge = (l) => `<i class="lb lb-${l.m}" style="background:${esc(l.c)};color:${ink(l.c)}" title="${esc(l.n || l.b)}">${esc(l.b)}</i>`;
const money = (v, cur) => (cur === 'NPR' ? `Rs ${Math.round(v).toLocaleString()}` : `$${Math.round(v).toLocaleString()}`);
const mapLink = (city, id) => `./?open=${encodeURIComponent(id)}#${city}`;
const delta = (v) => (v == null ? '' : `<span class="dl ${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${v > 0 ? '▲' : v < 0 ? '▼' : '•'} ${Math.abs(v).toFixed(1)}%</span>`);

function toast(t) {
  const el = $('toast');
  el.textContent = t;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, 2600);
}

function route() {
  const [city, date] = location.hash.slice(1).split('/');
  return { city: index[city] ? city : Object.keys(index)[0], date: /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : null };
}

async function start() {
  index = await fetch('weekly/index.json').then((r) => r.json());
  const groups = {};
  for (const [id, c] of Object.entries(index)) (groups[c.country] ||= []).push([id, c]);
  $('wk-city').replaceChildren(...Object.entries(groups).map(([country, list]) => {
    const g = document.createElement('optgroup');
    g.label = country;
    g.append(...list.map(([id, c]) => new Option(c.name, id)));
    return g;
  }));
  $('wk-city').onchange = () => { location.hash = $('wk-city').value; };
  $('wk-copy').onclick = async () => {
    const url = new URL($('wk-rss').getAttribute('href'), location.href).href;
    try { await navigator.clipboard.writeText(url); toast('Feed link copied. Paste it into your feed reader.'); } catch { prompt('Feed link', url); }
  };
  for (const a of document.querySelectorAll('[data-jump]')) {
    a.onclick = (e) => { e.preventDefault(); document.querySelector(a.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  }
  addEventListener('hashchange', show);
  show();
}

async function show() {
  const { city, date } = route();
  $('wk-city').value = city;
  const i = await fetch(date ? `weekly/${city}/${date}.json` : `weekly/${city}.json`).then((r) => r.json());
  if (!i.past) i.past = (await fetch(`weekly/${city}.json`).then((r) => r.json())).past;
  document.title = `${i.name} · Flat Finder Weekly`;
  $('wk-title').textContent = `${i.name.replace(' Valley', '')}, every Monday.`;
  $('wk-lede').textContent = i.rents
    ? `Official rents that moved, the week ahead, every line and what is new on the map in ${i.name}. Free, from official and open data, nothing estimated.`
    : `Where the homes are, the week ahead, ${i.lines ? 'every line ' : ''}and what is new on the map in ${i.name}. Free, from open data, nothing estimated.`;
  $('wk-rss').href = `weekly/${city}.xml`;
  $('wk-feed').href = `weekly/${city}.xml`;
  $('wk-feed').title = `Flat Finder Weekly · ${i.name}`;
  $('wk-map').href = `./#${city}`;
  $('nav-map').href = `./#${city}`;
  // the landscape header: Himalaya for Nepal, the harbour for Australia, lit by the real sun now
  $('wk-art').replaceChildren();
  hero = createHero($('wk-art'), { country: i.country, city });
  const sun = sunPosition(new Date(), i.center[1], i.center[0]);
  hero.update({ alt: sun.alt, az: sun.az, fx: 'clear', cloud: 0 });
  render(i, city, date);
  weather(i);
}

function section(id, kicker, title, body, note = '') {
  return `<section class="wk-sec" id="${id}"><div class="k">${kicker}</div><h2>${title}</h2>${body}${note ? `<p class="src">${note}</p>` : ''}</section>`;
}

function rentRows(rows, i, city, kind) {
  if (!rows?.length) return '<p class="empty">Nothing to show this week.</p>';
  return `<ol class="rows">${rows.map((r) => `<li><a href="${mapLink(city, r.id)}">
      <span class="nm"><b>${esc(r.name)}</b>${r.also?.length ? `<small>with ${esc(r.also.slice(0, 2).join(', '))}${r.also.length > 2 ? ` and ${r.also.length - 2} more` : ''}</small>` : ''}${kind === 'station' ? `<small>${esc(r.station)} station, ${Math.round(r.walk_m / 80)} min walk</small>` : ''}</span>
      <span class="pc">${esc(r.postcode || '')}</span>
      <span class="v"><b>${money(r.median, i.currency)}</b><small>/wk</small></span>
      ${kind === 'move' ? delta(r.yoy) : kind === 'busy' ? `<span class="dl">${(r.leases || 0).toLocaleString()} leases</span>` : `<span class="dl">${r.leases ? `${r.leases} leases` : ''}</span>`}
    </a></li>`).join('')}</ol>`;
}

function render(i, city, date) {
  const parts = [];
  const latest = i.past?.[0];
  const head = `<header class="wk-head">
      <div><div class="k">${date && date !== latest ? 'Past issue' : 'This week’s issue'}</div>
      <h2>${fmtDay(i.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
      <p class="muted">${fmtDay(i.week.from)} to ${fmtDay(i.week.to)} · ${i.name}${i.state ? `, ${esc(i.state)}` : ''}, ${esc(i.country)}</p></div>
      <div class="stats">
        <div><b>${i.counts.areas.toLocaleString()}</b><span>${esc(i.area_word)}s</span></div>
        <div><b>${i.counts.homes.toLocaleString()}</b><span>apartment blocks &amp; housing areas</span></div>
        <div><b>${i.counts.pois.toLocaleString()}</b><span>everyday places</span></div>
        ${i.counts.lines ? `<div><b>${i.counts.lines}</b><span>lines</span></div>` : ''}
        ${i.counts.areas_with_rent ? `<div><b>${i.counts.areas_with_rent.toLocaleString()}</b><span>with official rents</span></div>` : ''}
      </div></header>`;
  const jump = [];
  if (i.rents) {
    const r = i.rents;
    jump.push(['s-rents', 'Rent watch']);
    parts.push(section('s-rents', 'Rent watch', `Official rents, ${esc(r.period)}`,
      `<p class="intro">The median weekly rent of new leases across ${r.postcodes?.toLocaleString() || ''} postcodes is ${money(r.median_of_medians, i.currency)}. Where it moved most in a year, and where it is still lowest beside a station:</p>
       <div class="grid4">
         <div class="card"><h3>Biggest yearly rises</h3>${rentRows(r.rises, i, city, 'move')}</div>
         <div class="card"><h3>Biggest yearly falls</h3>${rentRows(r.falls, i, city, 'move')}</div>
         <div class="card"><h3>Cheapest 2-bedroom units near a station</h3>${rentRows(r.cheap_2bed_near_station, i, city, 'station')}</div>
         <div class="card"><h3>Busiest markets</h3>${rentRows(r.busiest, i, city, 'busy')}</div>
       </div>`,
      `${esc(r.publisher)}: ${esc(r.measure)}, by postcode, ${esc(r.period)}. Changes are year on year; only postcodes with 30 or more new leases are ranked. <a href="${esc(r.source)}" target="_blank" rel="noopener">Source ↗</a>`));
  } else if (i.rent_source?.url) {
    jump.push(['s-rents', 'Rents']);
    parts.push(section('s-rents', 'Rents', `Official ${esc(i.state)} rents are being added`,
      `<p class="intro">Flat Finder only shows official figures. ${esc(i.state)} publishes its rents through the <a href="${esc(i.rent_source.url)}" target="_blank" rel="noopener">${esc(i.rent_source.name)} ↗</a>; until they are in the map, ${i.name}'s ${esc(i.area_word)}s are matched on location, buildings and everyday places.</p>`));
  }
  if (i.homes) {
    jump.push(['s-homes', 'Where the homes are']);
    const rows = (xs, key, unit) => `<ol class="rows">${xs.map((a) => `<li><a href="${mapLink(city, a.id)}"><span class="nm"><b>${esc(a.name)}</b><small>${esc(a.muni || '')}</small></span><span class="v"><b>${a[key].toLocaleString()}</b><small>${unit}</small></span></a></li>`).join('')}</ol>`;
    parts.push(section('s-homes', 'Where the homes are', i.country === 'Nepal' ? 'Wards to start with' : `${i.area_word[0].toUpperCase()}${i.area_word.slice(1)}s to start with`,
      `<p class="intro">${i.country === 'Nepal' ? 'Nepal publishes no rents by area, so here is where the apartment blocks and housing colonies are, and where daily life is closest.' : ''}</p>
       <div class="grid2"><div class="card"><h3>Most apartment blocks and housing areas</h3>${rows(i.homes.most_blocks, 'blocks', 'mapped')}</div>
       <div class="card"><h3>Most everyday places</h3>${rows(i.homes.most_places, 'places', 'places')}</div></div>`,
      'Counts of what OpenStreetMap volunteers have mapped, so a few places may be missing.'));
  }
  jump.push(['s-week', 'The week ahead']);
  parts.push(section('s-week', 'The week ahead', `${fmtDay(i.week.from)} to ${fmtDay(i.week.to)}`,
    `<div class="wx-row" id="wk-wx"><p class="empty">Loading the 7-day forecast…</p></div>
     <h3 class="sub">Public holidays coming up</h3>
     ${i.week.holidays.length ? `<ul class="hol">${i.week.holidays.map((h) => `<li class="${h.this_week ? 'now' : ''}"><b>${fmtDay(h.date)}</b>${esc(h.name)}${h.this_week ? '<em>this week</em>' : ''}</li>`).join('')}</ul>` : '<p class="empty">None in the next six weeks.</p>'}`,
    `Forecast: Open-Meteo, live. Holidays${i.state ? ` for ${esc(i.state)}` : ''}: the open-source holidays library.`));
  if (i.lines) {
    jump.push(['s-lines', 'Getting around']);
    const f = i.lines.facts;
    const facts = [
      f.longest && `<div class="fact"><span>Longest line</span>${badge(f.longest)}<b>${esc(f.longest.n)}</b><small>${f.longest.km} km of track</small></div>`,
      f.highest && `<div class="fact"><span>Climbs highest</span>${badge(f.highest)}<b>${esc(f.highest.n)}</b><small>${f.highest.low} m to ${f.highest.high} m above the sea</small></div>`,
      f.hub && `<div class="fact"><span>Biggest interchange</span><b>${esc(f.hub.name)}</b><small>${f.hub.lines.map(badge).join(' ')}</small></div>`,
    ].filter(Boolean).join('');
    const byMode = Object.entries(MODE).map(([m, label]) => {
      const ls = i.lines.lines.filter((l) => l.m === m);
      return ls.length ? `<h3 class="sub">${label}</h3><div class="lines">${ls.map((l) => `<div class="ln">${badge(l)}<span class="nm"><b>${esc(l.n)}</b><small>${[l.km && `${l.km} km`, l.stations && `${l.stations} stations on the map`, l.high != null && `${l.low}–${l.high} m`].filter(Boolean).join(' · ')}</small></span></div>`).join('')}</div>` : '';
    }).join('');
    parts.push(section('s-lines', 'Getting around', `${i.lines.lines.length} lines, in their own colours`,
      `<div class="facts">${facts}</div>${byMode}<p><a class="btn" href="./#${city}">See every line move on the map →</a></p>`,
      'Lines and stations: OpenStreetMap route relations. Lengths along the track; heights from Open-Meteo at 50 points per line.'));
  }
  if (i.landmarks?.length) {
    jump.push(['s-3d', '3D landmarks']);
    parts.push(section('s-3d', '3D landmarks', 'Real roofs, built from OpenStreetMap',
      `<div class="marks">${i.landmarks.map((m) => `<a class="mark3d" href="./?at=${m.origin[0].toFixed(5)},${m.origin[1].toFixed(5)},17,60,25#${city}"><b>${esc(m.name)}</b><span>Fly there in 3D →</span></a>`).join('')}</div>`,
      'Built with Blosm (a Blender add-on) from OpenStreetMap buildings, heights and roof shapes.'));
  }
  if (i.new?.length) {
    jump.push(['s-new', 'New on the map']);
    parts.push(section('s-new', 'New on the map', 'What changed lately',
      `<ul class="news">${i.new.map((n) => `<li><time>${fmtDay(n.date)}</time><div><b>${esc(n.title)}</b><p>${esc(n.text)}</p></div></li>`).join('')}</ul>`));
  }
  jump.push(['s-links', 'Jobs & homes']);
  const chips = (xs) => xs.map((l) => `<a class="chip" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('');
  parts.push(section('s-links', 'Jobs, homes and getting around', `Where to look in ${i.name.replace(' Valley', '')}`,
    `<div class="grid3"><div class="card"><h3>Jobs</h3><div class="chips">${chips(i.links.jobs)}</div></div>
     <div class="card"><h3>Homes to rent</h3><div class="chips">${chips(i.links.homes)}</div></div>
     ${i.links.transport.length ? `<div class="card"><h3>Plan a trip</h3><div class="chips">${chips(i.links.transport)}</div></div>` : ''}</div>`,
    'Links open the live listings on those sites; Flat Finder copies nothing from them.'));
  $('wk-issue').innerHTML = head + parts.join('');
  $('wk-jump').innerHTML = jump.map(([id, l]) => `<a href="#${id}">${l}</a>`).join('');
  for (const a of $('wk-jump').querySelectorAll('a')) a.onclick = (e) => { e.preventDefault(); document.querySelector(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $('wk-past').innerHTML = `<div class="k">Past issues</div><h2>Every week of ${esc(i.name.replace(' Valley', ''))}</h2>
    <ul class="past">${(i.past || []).map((d) => `<li><a href="#${city}/${d}" class="${d === i.date ? 'on' : ''}"><b>${fmtDay(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b><span>${d === latest ? 'This week' : 'Issue'}</span></a></li>`).join('')}</ul>`;
  if (date) scrollTo({ top: 0 });
}

async function weather(i) {
  const el = $('wk-wx');
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${i.center[1].toFixed(3)}&longitude=${i.center[0].toFixed(3)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=7`;
    const j = await fetch(u).then((r) => r.json());
    const d = j.daily;
    el.innerHTML = d.time.map((t, k) => {
      const w = describe(d.weather_code[k]);
      return `<div class="day"><span class="dn">${k === 0 ? 'Today' : fmtDay(t, { weekday: 'short' })}</span><span class="ic" title="${esc(w.label)}">${w.icon}</span>
        <b>${Math.round(d.temperature_2m_max[k])}°</b><small>${Math.round(d.temperature_2m_min[k])}°</small>
        <span class="rain">${d.precipitation_probability_max[k] != null ? `${d.precipitation_probability_max[k]}% rain` : ''}</span></div>`;
    }).join('');
  } catch { el.innerHTML = '<p class="empty">The forecast did not load. Try again in a minute.</p>'; }
}

start();
