// Research log: replays real provenance lines from the build (every line has a source link). Never invents a step.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createFeed(el, modeEl, { events = [], name }) {
  let timer = null;
  let pool = [];
  // the log's lines arrive after the map is up (their own file), so they can be set later
  const setEvents = (list) => {
    events = list || [];
    pool = events.filter((e) => e.verified).length > 30 ? events.filter((e) => e.verified) : events;
  };
  setEvents(events);

  function push(e) {
    const d = document.createElement('div');
    if (e.verified) d.className = 'v';
    const step = e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.step)}</a>` : esc(e.step);
    d.innerHTML = `${step} · <em>${esc(name(e.sid))}</em><br><b>${esc(e.finding)}</b>`;
    el.prepend(d);
    requestAnimationFrame(() => d.classList.add('on'));
    while (el.children.length > 14) el.lastChild.remove();
  }
  const stop = () => { clearInterval(timer); timer = null; };

  function ambient() {
    stop();
    modeEl.textContent = 'replay';
    if (!pool.length) return;
    let i = Math.floor(Math.random() * pool.length);
    timer = setInterval(() => push(pool[i++ % pool.length]), 2000);
  }

  function play(sid) {
    stop();
    el.innerHTML = '';
    modeEl.textContent = 'this place';
    const list = events.filter((e) => e.sid === sid);
    let i = 0;
    timer = setInterval(() => { if (i >= list.length) return stop(); push(list[i++]); }, 520);
  }

  // Intro: a quick sweep naming real places as they are indexed.
  function sweep(items, ms, line) {
    stop();
    modeEl.textContent = 'indexing';
    const pick = items.slice().sort(() => Math.random() - 0.5).slice(0, 16);
    let i = 0;
    timer = setInterval(() => {
      if (i >= pick.length) return ambient();
      const it = pick[i++];
      push({ sid: it.id, step: 'Indexed', finding: line(it), url: it.osm ? `https://www.openstreetmap.org/${it.osm}` : null });
    }, ms / 16);
  }

  return { ambient, play, sweep, stop, setEvents };
}
