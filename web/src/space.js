// Deep space behind the globe: stars at three depths that twinkle and drift as the Earth turns, the Milky Way,
// the Moon, now and then a shooting star, and satellites (the ISS among them) on tilted orbits that pass behind
// the planet. Drawn only while space is in view (zoomed out), at most 30 frames a second, and never with
// reduced motion (then one still frame).

const TWO_PI = Math.PI * 2;

export function startSpace(map, canvas) {
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, dpr = 1, milky = null, raf = 0, last = 0, shooting = null, nextShot = performance.now() + 4000;
  const rnd = mulberry(20261130);
  const stars = Array.from({ length: 1100 }, () => {
    const depth = rnd() < 0.62 ? 0 : rnd() < 0.75 ? 1 : 2;
    const tint = rnd();
    return { x: rnd(), y: rnd(), depth, r: [0.45, 0.8, 1.25][depth] * (0.7 + rnd() * 0.6), a: 0.35 + rnd() * 0.6,
      tw: 0.6 + rnd() * 2.4, ph: rnd() * TWO_PI, c: tint < 0.12 ? '200,216,255' : tint < 0.2 ? '255,226,190' : '255,255,255' };
  });
  // the ISS, a few satellites and a polar orbiter, each on its own tilted orbit (radius in globe radii)
  const sats = [
    { name: 'ISS', R: 1.16, inc: 0.46, rot: -0.35, speed: 0.11, ph: 0.3, size: 2.2, color: '255,244,214' },
    { R: 1.32, inc: 0.2, rot: 0.5, speed: 0.07, ph: 2.1, size: 1.4, color: '220,235,255' },
    { R: 1.5, inc: 0.82, rot: 1.2, speed: 0.05, ph: 4.0, size: 1.3, color: '220,235,255' },
    { R: 1.85, inc: 0.1, rot: -0.1, speed: 0.028, ph: 1.0, size: 1.6, color: '255,230,200' },
  ];

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth;
    h = innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    milky = makeMilkyWay(Math.max(w, h) * 1.6, rnd);
  }

  function draw(now) {
    const z = map.getZoom();
    const vis = Math.max(0, Math.min(1, (5.4 - z) / 1.4)); // fades out as the Earth fills the screen
    canvas.style.opacity = vis.toFixed(3);
    if (vis <= 0) return false;
    const t = now / 1000;
    const c = map.getCenter();
    const bearing = (map.getBearing() * Math.PI) / 180;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#0b1230');
    bg.addColorStop(0.55, '#060a1c');
    bg.addColorStop(1, '#020309');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // the sky turns with the Earth: shift by the camera's longitude and latitude, turn with its bearing
    const sx = (c.lng / 360) * w * 0.9, sy = (c.lat / 180) * h * 0.5;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-bearing * 0.5);
    ctx.globalAlpha = 0.55;
    const mw = milky.width;
    ctx.drawImage(milky, -mw / 2 - ((sx * 0.25) % mw), -mw / 2 + sy * 0.15);
    ctx.restore();
    ctx.globalAlpha = 1;
    for (const s of stars) {
      const par = [0.18, 0.32, 0.5][s.depth];
      let x = (s.x * w * 1.4 - sx * par) % (w * 1.4);
      if (x < 0) x += w * 1.4;
      let y = (s.y * h * 1.4 + sy * par) % (h * 1.4);
      if (y < 0) y += h * 1.4;
      x -= w * 0.2;
      y -= h * 0.2;
      const a = reduce ? s.a : s.a * (0.65 + 0.35 * Math.sin(t * s.tw + s.ph));
      ctx.fillStyle = `rgba(${s.c},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, TWO_PI);
      ctx.fill();
      if (s.depth === 2 && s.a > 0.8) { // the brightest have a soft cross of light
        ctx.fillStyle = `rgba(${s.c},${(a * 0.25).toFixed(3)})`;
        ctx.fillRect(x - s.r * 3, y - 0.3, s.r * 6, 0.6);
        ctx.fillRect(x - 0.3, y - s.r * 3, 0.6, s.r * 6);
      }
    }
    // the Moon, high to one side, lit from the Sun's side
    moon(ctx, w * 0.86 - sx * 0.05, h * 0.2 + sy * 0.04, Math.max(16, Math.min(w, h) * 0.028));
    // the globe on screen (MapLibre's globe radius is world size / 2π)
    const R = ((512 * 2 ** z) / TWO_PI) * 0.94;
    const cx = w / 2, cy = h / 2;
    for (const s of sats) {
      const a = s.ph + t * s.speed * (reduce ? 0 : 1);
      const trail = 14;
      for (let k = trail; k >= 0; k--) {
        const ak = a - k * 0.012;
        const ox = Math.cos(ak) * R * s.R, oy = Math.sin(ak) * R * s.R * s.inc;
        const px = cx + ox * Math.cos(s.rot) - oy * Math.sin(s.rot);
        const py = cy + ox * Math.sin(s.rot) + oy * Math.cos(s.rot);
        const behind = Math.sin(ak) < 0 && Math.hypot(px - cx, py - cy) < R; // hidden by the planet
        if (behind) continue;
        const alpha = k === 0 ? 1 : (1 - k / trail) * 0.35;
        ctx.fillStyle = `rgba(${s.color},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, k === 0 ? s.size : s.size * 0.6, 0, TWO_PI);
        ctx.fill();
        if (k === 0) {
          const blink = 0.5 + 0.5 * Math.sin(t * 6 + s.ph);
          ctx.fillStyle = `rgba(${s.color},${(0.25 * blink).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, s.size * 3.2, 0, TWO_PI);
          ctx.fill();
          if (s.name && z < 3.2) {
            ctx.font = '600 10px Inter, system-ui, sans-serif';
            ctx.fillStyle = 'rgba(255,244,214,.75)';
            ctx.fillText(s.name, px + 7, py - 6);
          }
        }
      }
    }
    // a shooting star now and then
    if (!reduce && !shooting && now > nextShot) {
      shooting = { x: rnd() * w, y: rnd() * h * 0.5, vx: 5 + rnd() * 6, vy: 2 + rnd() * 3, life: 0 };
      nextShot = now + 5000 + rnd() * 9000;
    }
    if (shooting) {
      const s = shooting;
      s.life += 1;
      const len = 14;
      const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * len, s.y - s.vy * len);
      g.addColorStop(0, 'rgba(255,255,255,.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * len, s.y - s.vy * len);
      ctx.stroke();
      s.x += s.vx;
      s.y += s.vy;
      if (s.life > 40 || s.x > w + 50 || s.y > h + 50) shooting = null;
    }
    return true;
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    const idle = map.getZoom() > 5.4;
    if (now - last < (idle ? 500 : 33)) return; // look rarely while space is out of sight
    last = now;
    draw(now);
  }

  resize();
  addEventListener('resize', resize);
  if (reduce) {
    const still = () => draw(performance.now());
    map.on('moveend', still);
    still();
    return () => map.off('moveend', still);
  }
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}

function moon(ctx, x, y, r) {
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 3.2);
  glow.addColorStop(0, 'rgba(255,250,235,.22)');
  glow.addColorStop(1, 'rgba(255,250,235,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, TWO_PI);
  ctx.fill();
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  body.addColorStop(0, '#fbf6e9');
  body.addColorStop(1, '#cfc7b4');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,140,120,.35)'; // maria
  for (const [dx, dy, k] of [[-0.3, -0.2, 0.28], [0.2, 0.1, 0.22], [-0.05, 0.35, 0.16], [0.35, -0.3, 0.12]]) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, k * r, 0, TWO_PI);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(4,6,15,.55)'; // the night side
  ctx.beginPath();
  ctx.arc(x + r * 0.55, y + r * 0.1, r * 1.02, 0, TWO_PI);
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TWO_PI);
  ctx.fill();
  ctx.restore();
}

// the Milky Way: a soft band of faint stars and glow, drawn once off screen
function makeMilkyWay(size, rnd) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(size);
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2);
  g.rotate(-0.55);
  const band = g.createLinearGradient(0, -size * 0.12, 0, size * 0.12);
  band.addColorStop(0, 'rgba(120,140,220,0)');
  band.addColorStop(0.5, 'rgba(170,175,230,.16)');
  band.addColorStop(1, 'rgba(120,140,220,0)');
  g.fillStyle = band;
  g.fillRect(-size / 2, -size * 0.12, size, size * 0.24);
  for (let i = 0; i < 2600; i++) {
    const x = (rnd() - 0.5) * size, y = (rnd() + rnd() + rnd() - 1.5) * size * 0.07;
    g.fillStyle = `rgba(230,232,255,${(0.08 + rnd() * 0.3).toFixed(2)})`;
    g.fillRect(x, y, rnd() < 0.9 ? 0.8 : 1.4, rnd() < 0.9 ? 0.8 : 1.4);
  }
  for (let i = 0; i < 26; i++) { // glowing clouds of gas along the band
    const x = (rnd() - 0.5) * size * 0.9, y = (rnd() - 0.5) * size * 0.08, r = size * (0.02 + rnd() * 0.05);
    const neb = g.createRadialGradient(x, y, 0, x, y, r);
    const hue = rnd() < 0.5 ? '255,170,200' : '150,190,255';
    neb.addColorStop(0, `rgba(${hue},.07)`);
    neb.addColorStop(1, `rgba(${hue},0)`);
    g.fillStyle = neb;
    g.beginPath();
    g.arc(x, y, r, 0, TWO_PI);
    g.fill();
  }
  return c;
}

// a small seeded random generator, so the sky is the same every visit
function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
