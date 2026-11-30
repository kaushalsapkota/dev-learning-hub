import './hero.css';
// Animated landscape header for the panel. Pure SVG + CSS animation (cheap: transforms and opacity only).
// Nepal: Himalayan ridges, drifting clouds, a flowing river, prayer flags. Australia: harbour waves, sailboat, gulls, skyline.
// update() takes the live sun and weather, so the header shows the real time of day and the real sky.

const NS = 'http://www.w3.org/2000/svg';

const ridge = (pts, h = 120) => `M0 ${h} L${pts.map(([x, y]) => `${x} ${y}`).join(' L')} L360 ${h} Z`;
// jagged Himalaya with snow caps
const HIMAL = [[0, 66], [22, 52], [38, 60], [58, 34], [72, 46], [88, 28], [104, 44], [122, 38], [140, 18], [156, 36], [176, 30], [194, 46], [214, 24], [230, 40], [252, 32], [270, 50], [290, 26], [306, 42], [326, 36], [344, 54], [360, 46]];
const SNOW = (pts) => pts.filter((_, i) => i % 2 === 1).map(([x, y]) => `M${x - 9} ${y + 10} L${x} ${y} L${x + 9} ${y + 10} L${x + 4} ${y + 8} L${x} ${y + 12} L${x - 4} ${y + 8} Z`).join(' ');
const MID = [[0, 78], [30, 66], [60, 74], [92, 60], [126, 70], [160, 58], [196, 72], [232, 62], [268, 74], [300, 62], [332, 72], [360, 66]];
const FRONT = [[0, 92], [40, 84], [80, 90], [120, 80], [170, 92], [220, 84], [260, 94], [310, 82], [360, 90]];
const FLAG_COLORS = ['#1e5bd6', '#f4f4f4', '#d92b2b', '#17a34a', '#f2c230'];

function nepalSVG() {
  const flags = Array.from({ length: 11 }, (_, i) => {
    const x = 18 + i * 10.5, y = 22 + Math.pow((i - 5) / 5, 2) * -8 + 8;
    return `<path class="flag" style="animation-delay:${(i * 0.17).toFixed(2)}s;transform-origin:${x}px ${y}px" d="M${x} ${y} l7 1.5 l-6 7 z" fill="${FLAG_COLORS[i % 5]}"/>`;
  }).join('');
  return `
  <g class="far drift-a"><path d="${ridge(HIMAL)}" fill="url(#hx-far)"/><path d="${SNOW(HIMAL)}" fill="url(#hx-snow)"/></g>
  <g class="drift-b"><path d="${ridge(MID)}" fill="var(--hx-mid)"/></g>
  <g class="clouds">${cloud(40, 30, 1)}${cloud(210, 20, 0.8)}${cloud(320, 38, 0.6)}</g>
  <g class="drift-c"><path d="${ridge(FRONT)}" fill="var(--hx-front)"/></g>
  <path class="river" d="M-10 112 C 60 100, 110 118, 170 106 S 280 98, 370 110" fill="none" stroke="var(--hx-water)" stroke-width="5" stroke-linecap="round"/>
  <path class="river flow" d="M-10 112 C 60 100, 110 118, 170 106 S 280 98, 370 110" fill="none" stroke="#e6f6ff" stroke-width="1.6" stroke-linecap="round"/>
  <g class="flags"><path d="M14 18 Q 70 36 132 14" fill="none" stroke="rgba(255,255,255,.55)" stroke-width=".6"/>${flags}</g>`;
}

function cloud(x, y, s) {
  return `<g class="cloud" style="--x:${x}px;--dur:${(70 + x / 6).toFixed(0)}s"><g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="0" rx="22" ry="7" fill="var(--hx-cloud)"/><ellipse cx="12" cy="-5" rx="13" ry="8" fill="var(--hx-cloud)"/><ellipse cx="-10" cy="-3" rx="10" ry="6" fill="var(--hx-cloud)"/></g></g>`;
}

function waves() {
  // a wave strip wider than the view, sliding sideways forever
  const wave = (y, amp, len) => {
    let d = `M-${len} ${y}`;
    for (let x = -len; x < 720; x += len) d += ` q ${len / 4} ${-amp} ${len / 2} 0 t ${len / 2} 0`;
    return `${d} L720 120 L-${len} 120 Z`;
  };
  return `<path class="wave w1" d="${wave(92, 4, 40)}" fill="var(--hx-water)" opacity=".75"/>
    <path class="wave w2" d="${wave(100, 3, 30)}" fill="var(--hx-water2)" opacity=".85"/>
    <path class="wave w3" d="${wave(108, 2.5, 24)}" fill="var(--hx-water3)"/>`;
}

function sydneySkyline() {
  // Harbour Bridge arch + Opera House sails + towers (stylised)
  return `<g fill="var(--hx-front)">
    <rect x="180" y="40" width="9" height="50"/><rect x="192" y="28" width="11" height="62"/><rect x="206" y="46" width="8" height="44"/><rect x="216" y="34" width="10" height="56"/>
    <rect x="229" y="50" width="7" height="40"/><rect x="238" y="22" width="8" height="68"/><rect x="249" y="44" width="10" height="46"/></g>
    <g fill="none" stroke="var(--hx-front)" stroke-width="2.4"><path d="M262 90 Q 300 52 338 90"/><path d="M270 90 L270 76 M330 90 L330 76" /></g>
    <g fill="var(--hx-front)"><path d="M262 90 L338 90 L338 92 L262 92 Z"/></g>
    <g fill="var(--hx-sails)"><path d="M96 90 Q 104 66 116 64 Q 110 76 112 90 Z"/><path d="M110 90 Q 120 70 134 68 Q 126 80 128 90 Z"/><path d="M126 90 Q 138 74 150 74 Q 142 82 144 90 Z"/><rect x="92" y="89" width="58" height="3"/></g>`;
}

function melbourneSkyline() {
  return `<g fill="var(--hx-front)">
    <rect x="150" y="44" width="10" height="46"/><rect x="162" y="30" width="12" height="60"/><rect x="176" y="14" width="13" height="76"/><path d="M182 14 l0 -8"/>
    <rect x="191" y="38" width="9" height="52"/><rect x="202" y="26" width="11" height="64"/><rect x="215" y="48" width="9" height="42"/><rect x="226" y="34" width="12" height="56"/>
    <rect x="240" y="52" width="10" height="38"/></g>`;
}

// the other Australian cities: their towers on the water, each with one landmark it is known by
function towers(x0, hs) {
  return hs.map((h, i) => `<rect x="${x0 + i * 12}" y="${90 - h}" width="${9 + (i % 3)}" height="${h}"/>`).join('');
}
function citySkyline(city) {
  if (city === 'melbourne') return melbourneSkyline();
  if (city === 'brisbane') { // CBD towers and the Story Bridge's cantilever truss
    return `<g fill="var(--hx-front)">${towers(124, [40, 58, 72, 50, 64, 44, 36])}</g>
      <g fill="none" stroke="var(--hx-front)" stroke-width="2"><path d="M214 90 L232 66 L252 84 L272 84 L292 66 L310 90"/><path d="M232 66 L232 90 M292 66 L292 90 M214 84 L310 84"/></g>`;
  }
  if (city === 'canberra') { // Parliament House under its four-legged flagmast, low among the hills
    return `<g fill="var(--hx-front)"><path d="M150 90 Q 230 70 320 90 Z" opacity=".55"/><rect x="190" y="80" width="90" height="10"/></g>
      <g fill="none" stroke="var(--hx-front)" stroke-width="1.6"><path d="M222 80 L235 36 L248 80 M228 80 L235 36 L242 80"/></g>
      <path d="M235 36 l0 -8 l9 3 l-9 3" fill="var(--hx-sails)"/>`;
  }
  if (city === 'newcastle' || city === 'wollongong') { // the lighthouse on the headland
    return `<g fill="var(--hx-front)"><path d="M90 90 Q 120 70 170 74 L 190 90 Z"/>${towers(220, city === 'newcastle' ? [30, 42, 26, 36] : [26, 34, 22])}
      <path d="M128 74 L132 50 L138 50 L142 74 Z"/><rect x="129" y="44" width="12" height="6"/></g>
      <circle cx="135" cy="46" r="3" fill="var(--hx-sun)"/>`;
  }
  if (city === 'perth' || city === 'adelaide') return `<g fill="var(--hx-front)">${towers(170, city === 'perth' ? [44, 70, 56, 82, 48, 38] : [34, 46, 52, 40, 30])}</g>`;
  return sydneySkyline();
}

function australiaSVG(city) {
  return `
  <g class="clouds">${cloud(60, 26, 0.9)}${cloud(250, 18, 0.7)}</g>
  <g class="gulls"><path d="M80 34 q4 -4 8 0 q4 -4 8 0" /><path d="M104 26 q3 -3 6 0 q3 -3 6 0" /></g>
  ${citySkyline(city)}
  <g class="boat"><path d="M0 96 l18 0 l-3 4 l-12 0 z" fill="var(--hx-front)"/><path d="M9 95 l0 -16 l8 14 z" fill="var(--hx-sails)"/></g>
  <g class="waves">${waves()}</g>`;
}

export function createHero(el, { country, city }) {
  const nepal = country === 'Nepal';
  const stars = Array.from({ length: 28 }, (_, i) => `<circle class="star" style="animation-delay:${(i % 7) * 0.6}s" cx="${(i * 47) % 360}" cy="${(i * 23) % 60}" r="${i % 5 === 0 ? 1 : 0.6}"/>`).join('');
  el.innerHTML = `<svg viewBox="0 0 360 120" preserveAspectRatio="xMidYMid slice" xmlns="${NS}" aria-hidden="true">
    <defs>
      <linearGradient id="hx-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--hx-sky1)"/><stop offset="1" stop-color="var(--hx-sky2)"/></linearGradient>
      <linearGradient id="hx-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--hx-far1)"/><stop offset="1" stop-color="var(--hx-far2)"/></linearGradient>
      <linearGradient id="hx-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--hx-snow)"/><stop offset="1" stop-color="var(--hx-snow)" stop-opacity=".4"/></linearGradient>
      <radialGradient id="hx-glow"><stop offset="0" stop-color="var(--hx-sun)" stop-opacity=".55"/><stop offset="1" stop-color="var(--hx-sun)" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="360" height="120" fill="url(#hx-sky)"/>
    <g class="stars">${stars}</g>
    <g class="sun"><circle r="26" fill="url(#hx-glow)"/><circle r="8" fill="var(--hx-sun)"/></g>
    ${nepal ? nepalSVG() : australiaSVG(city)}
    <g class="rain">${Array.from({ length: 40 }, (_, i) => `<line x1="${(i * 37) % 380}" y1="${-10 - (i * 13) % 60}" x2="${(i * 37) % 380 - 4}" y2="${-2 - (i * 13) % 60}" style="animation-delay:-${((i * 0.13) % 1).toFixed(2)}s"/>`).join('')}</g>
    <g class="snowfall">${Array.from({ length: 30 }, (_, i) => `<circle cx="${(i * 41) % 360}" cy="${-5 - (i * 11) % 50}" r="${1 + (i % 3) * 0.5}" style="animation-delay:-${((i * 0.37) % 4).toFixed(2)}s"/>`).join('')}</g>
    <rect class="mist" width="360" height="120"/>
  </svg>`;
  const svg = el.querySelector('svg');
  const sunEl = el.querySelector('.sun');

  // palettes per time of day (blended by sun height) — Nepal greens, Australia sea blues
  const P = {
    night: { sky1: '#05070f', sky2: '#1a2140', far1: '#3a4560', far2: '#1b2236', snow: '#c8d4ff', mid: '#141b2c', front: '#0b1019', water: '#22355c', water2: '#1b2c4d', water3: '#14213b', cloud: 'rgba(120,130,160,.35)', sun: '#e8ecff', sails: '#9aa7c7' },
    golden: { sky1: '#5a5ea8', sky2: '#ffb070', far1: '#d9a0a0', far2: '#8f6f8f', snow: '#ffe2c4', mid: '#6b5a73', front: '#2d2a38', water: '#e08a5c', water2: '#b9705a', water3: '#7a4c4c', cloud: 'rgba(255,214,190,.8)', sun: '#ffd27a', sails: '#ffe7cf' },
    day: { sky1: '#3e7fd6', sky2: '#bfe0ff', far1: '#dfe9f5', far2: '#9db4cf', snow: '#ffffff', mid: '#5f8a76', front: '#2f5a43', water: '#2f8fd8', water2: '#2479c0', water3: '#1a5f9e', cloud: 'rgba(255,255,255,.9)', sun: '#fff3c4', sails: '#ffffff' },
  };
  const mix = (a, b, t) => {
    if (a.startsWith('rgba')) return t < 0.5 ? a : b;
    const pa = a.match(/\w\w/g).map((x) => parseInt(x, 16)), pb = b.match(/\w\w/g).map((x) => parseInt(x, 16));
    return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  return {
    update({ alt = 30, az = 0, fx = 'clear', cloud = 0 } = {}) {
      let pal;
      if (alt <= -6) pal = P.night;
      else if (alt < 2) pal = Object.fromEntries(Object.keys(P.day).map((k) => [k, mix(P.night[k], P.golden[k], (alt + 6) / 8)]));
      else if (alt < 14) pal = Object.fromEntries(Object.keys(P.day).map((k) => [k, mix(P.golden[k], P.day[k], (alt - 2) / 12)]));
      else pal = P.day;
      const grey = cloud / 100 * 0.6 + (['rain', 'drizzle', 'storm', 'snow', 'fog'].includes(fx) ? 0.3 : 0);
      for (const [k, v] of Object.entries(pal)) {
        const val = (k === 'sky1' || k === 'sky2') && grey > 0.2 && !v.startsWith('rgba') ? mix(v, alt > -6 ? '#8d99a8' : '#141820', Math.min(0.75, grey)) : v;
        svg.style.setProperty(`--hx-${k}`, val);
      }
      // the sun (or moon) sits where it really is: east on the left, west on the right
      const night = alt <= -6;
      const x = night ? 290 : 30 + Math.max(0, Math.min(300, ((az - 45) / 270) * 300));
      const y = night ? 22 : Math.max(10, 96 - alt * 1.25);
      sunEl.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      svg.dataset.fx = fx;
      svg.dataset.night = night ? '1' : '0';
      svg.dataset.cloudy = cloud > 60 ? '1' : '0';
    },
  };
}
